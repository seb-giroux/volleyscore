import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import type { ParsedPdfPayload, School, Team } from '../shared/types.js';
import { linkTeamToSchool, normalizeTeamSuffix, resolveTeam, slugify } from '../shared/normalize.js';
import { SITE_NAME } from '../shared/seo.js';
import { DataFileError } from './fsStore.js';
import {
  createCheckpoint,
  getSnapshot,
  getUnrecordedChanges,
  listSnapshots,
  withMutation,
} from './history.js';
import { parsePdfBuffer } from './pdfParsers.js';
import {
  activateSeason,
  createSeason,
  deleteSeason,
  ensureInitialized,
  getAllData,
  getConfig,
  getSchools,
  getSeasonSummaries,
  getTeams,
  getTournaments,
  importPayload,
  importRseqFiles,
  mergeTeams,
  parseRemoteFile,
  renameSeason,
  restoreVersion,
  saveConfig,
  saveSchools,
  saveTeams,
  saveTournaments,
  scanRseqFiles,
  UserError,
} from './store.js';
import { assertRseqUploadUrl } from './rseqSource.js';

const PORT = Number(process.env.PORT || 3001);
const app = express();

app.use(cors());
app.use(express.json({ limit: '15mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

// Simple in-memory session tokens for Admin PIN authentication
const activeTokens = new Set<string>();

async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const pinHeader = String(req.headers['x-admin-pin'] || '').trim();

  if (token && activeTokens.has(token)) {
    return next();
  }
  if (pinHeader) {
    const cfg = await getConfig();
    if (pinHeader === cfg.adminPin) return next();
  }
  res.status(401).json({ error: 'Authentification administrateur requise.' });
}

/** Validation errors → 400 with their message; corrupt data files → 500 with a recovery hint. */
function sendError(res: Response, err: unknown, fallback: string) {
  if (err instanceof UserError) {
    res.status(400).json({ error: err.message });
    return;
  }
  console.error(`${fallback}`, err);
  res.status(500).json({ error: err instanceof DataFileError ? err.message : fallback });
}

// --- Public API ---

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/data', async (_req, res) => {
  try {
    const bundle = await getAllData();
    res.json(bundle);
  } catch (err) {
    sendError(res, err, 'Impossible de charger les données locales.');
  }
});

// --- Admin Auth ---

app.post('/api/admin/login', async (req, res) => {
  try {
    const pin = String(req.body?.pin ?? '').trim();
    const cfg = await getConfig();
    if (!pin || pin !== cfg.adminPin) {
      res.status(401).json({ error: 'NIP invalide.' });
      return;
    }
    const token = crypto.randomBytes(24).toString('hex');
    activeTokens.add(token);
    res.json({ token });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Erreur de connexion.' });
  }
});

app.post('/api/admin/logout', (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (token) activeTokens.delete(token);
  res.json({ ok: true });
});

app.get('/api/admin/verify', requireAdmin, (_req, res) => {
  res.json({ authenticated: true });
});

app.put('/api/admin/config', requireAdmin, async (req, res) => {
  try {
    const { regionName, newPin } = req.body ?? {};
    const partial: Record<string, string> = {};
    if (typeof regionName === 'string' && regionName.trim()) partial.regionName = regionName.trim();
    if (typeof newPin === 'string' && newPin.trim().length >= 4) partial.adminPin = newPin.trim();
    await saveConfig(partial);
    const data = await getAllData();
    res.json({ config: data.config });
  } catch (err) {
    sendError(res, err, 'Impossible de mettre à jour la configuration.');
  }
});

// --- Admin PDF Import (Parse -> Review -> Commit) ---

app.post(
  '/api/admin/parse-pdf',
  requireAdmin,
  upload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Aucun fichier PDF reçu.' });
        return;
      }
      const forcedTypeRaw = String(req.body?.type || '').trim();
      const forcedType =
        forcedTypeRaw === 'calendar' ||
        forcedTypeRaw === 'standings' ||
        forcedTypeRaw === 'results' ||
        forcedTypeRaw === 'schedule'
          ? forcedTypeRaw
          : undefined;

      // Fix Latin-1 filename encoding from multipart headers when needed
      const fileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      const parsed = await parsePdfBuffer(new Uint8Array(req.file.buffer), fileName, forcedType);
      res.json(parsed);
    } catch (err) {
      console.error('PDF parse error:', err);
      res.status(500).json({
        error:
          err instanceof Error
            ? `Erreur lors de l'analyse du PDF : ${err.message}`
            : "Erreur lors de l'analyse du PDF.",
      });
    }
  }
);

app.post('/api/admin/commit-import', requireAdmin, async (req, res) => {
  try {
    const payload = req.body as ParsedPdfPayload;
    if (!payload || !payload.type) {
      res.status(400).json({ error: 'Données d’import invalides.' });
      return;
    }
    const result = await importPayload(payload);
    const data = await getAllData();
    res.json({ ...result, data });
  } catch (err) {
    if (err instanceof UserError) {
      sendError(res, err, '');
      return;
    }
    console.error('Commit import error:', err);
    res.status(500).json({
      error:
        err instanceof Error
          ? `Erreur lors de la sauvegarde : ${err.message}`
          : 'Erreur lors de la sauvegarde.',
    });
  }
});

// --- Admin RSEQ website import (results and standings PDFs) ---

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

app.get('/api/admin/rseq/files', requireAdmin, async (_req, res) => {
  try {
    res.json(await scanRseqFiles());
  } catch (err) {
    console.error('RSEQ scan error:', err);
    res.status(502).json({ error: `Vérification du site RSEQ impossible : ${errorMessage(err)}` });
  }
});

/** Downloads and parses one file for review in the import panel (nothing is saved). */
app.post('/api/admin/rseq/parse', requireAdmin, async (req, res) => {
  try {
    res.json(await parseRemoteFile(assertRseqUploadUrl(req.body?.url)));
  } catch (err) {
    console.error('RSEQ parse error:', err);
    res.status(err instanceof UserError ? 400 : 502).json({ error: errorMessage(err) });
  }
});

app.post('/api/admin/rseq/import', requireAdmin, async (req, res) => {
  try {
    const urls: unknown = req.body?.urls;
    if (!Array.isArray(urls) || urls.length === 0) {
      res.status(400).json({ error: 'Aucun fichier sélectionné.' });
      return;
    }
    let checked: string[];
    try {
      checked = urls.map((u) => assertRseqUploadUrl(u));
    } catch (err) {
      res.status(400).json({ error: errorMessage(err) });
      return;
    }
    const outcomes = await importRseqFiles([...new Set(checked)]);
    res.json({ outcomes, data: await getAllData() });
  } catch (err) {
    sendError(res, err, "Erreur lors de l'import des fichiers RSEQ.");
  }
});

// --- Admin Schools CRUD ---

app.post('/api/admin/schools', requireAdmin, async (req, res) => {
  try {
    const body = req.body as Partial<School>;
    if (!body.name?.trim()) {
      res.status(400).json({ error: "Le nom de l'école est requis." });
      return;
    }
    const id = body.id?.trim() || slugify(body.name);
    const school: School = {
      id,
      name: body.name.trim(),
      shortName: body.shortName?.trim() || undefined,
      nickname: body.nickname?.trim() || undefined,
      address: (body.address || '').trim(),
      city: (body.city || '').trim(),
      postalCode: body.postalCode?.trim() || undefined,
      primaryColor: body.primaryColor || '#1d4ed8',
      secondaryColor: body.secondaryColor || '#facc15',
      aliases: Array.isArray(body.aliases)
        ? body.aliases.map((a) => String(a).trim()).filter(Boolean)
        : [],
    };
    const result = await withMutation(
      (r) => `École « ${school.name} » ${r.created ? 'ajoutée' : 'modifiée'}`,
      'edit',
      async () => {
        const schools = await getSchools();
        const idx = schools.findIndex((s) => s.id === id);
        if (idx >= 0) schools[idx] = school;
        else schools.push(school);
        schools.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
        await saveSchools(schools);
        return { schools, created: idx < 0 };
      }
    );
    res.json({ school, schools: result.schools });
  } catch (err) {
    sendError(res, err, "Impossible de sauvegarder l'école.");
  }
});

app.delete('/api/admin/schools/:id', requireAdmin, async (req, res) => {
  try {
    const result = await withMutation(
      (r) => `École « ${r.removed?.name ?? String(req.params.id)} » supprimée`,
      'edit',
      async () => {
        const schools = await getSchools();
        const removed = schools.find((s) => s.id === String(req.params.id));
        const filtered = schools.filter((s) => s.id !== String(req.params.id));
        if (removed) await saveSchools(filtered);
        return { schools: filtered, removed };
      }
    );
    res.json({ schools: result.schools });
  } catch (err) {
    sendError(res, err, "Impossible de supprimer l'école.");
  }
});

// --- Admin Teams CRUD & Merge ---

app.post('/api/admin/teams', requireAdmin, async (req, res) => {
  try {
    const body = req.body as Partial<Team>;
    const schoolId = body.schoolId?.trim() || undefined;
    const name = body.name?.trim() || undefined;
    const overridePrimary = body.primaryColor?.trim() || undefined;
    const overrideSecondary = body.secondaryColor?.trim() || undefined;

    if (!body.divisionId?.trim()) {
      res.status(400).json({ error: "La catégorie de l'équipe est requise." });
      return;
    }
    if (body.suffix != null && typeof body.suffix !== 'string') {
      throw new UserError("Le suffixe de l'équipe doit être du texte.");
    }
    if (!schoolId && body.suffix?.trim()) {
      throw new UserError("Associez une école à l'équipe pour utiliser un suffixe.");
    }
    if (!schoolId && !name) {
      res.status(400).json({
        error: "Veuillez associer une école ou fournir un nom d'équipe.",
      });
      return;
    }
    const divisionId = body.divisionId.trim();

    const result = await withMutation(
      (r) => `Équipe « ${r.displayName} » ${r.created ? 'ajoutée' : 'modifiée'}`,
      'edit',
      async () => {
        const [schools, teams] = await Promise.all([getSchools(), getTeams()]);
        const school = schoolId ? schools.find((s) => s.id === schoolId) : undefined;
        if (schoolId && !school) throw new UserError('École introuvable.');
        const suffix = normalizeTeamSuffix(body.suffix);
        const idName = name || [school?.name, suffix].filter(Boolean).join(' ');
        const id = body.id?.trim() || `${divisionId}__${slugify(idName)}`;
        const idx = teams.findIndex((t) => t.id === id);
        if (idx >= 0 && !body.id?.trim()) throw new UserError('Cette équipe existe déjà.');

        const input: Team = {
          id,
          divisionId,
          schoolId,
          name,
          aliases: Array.isArray(body.aliases)
            ? body.aliases.map((a) => String(a).trim()).filter(Boolean)
            : teams[idx]?.aliases ?? [],
          suffix,
          primaryColor: overridePrimary,
          secondaryColor: overrideSecondary,
        };
        const team = school ? linkTeamToSchool(input, school) : input;
        if (idx >= 0) teams[idx] = team;
        else teams.push(team);
        await saveTeams(teams);
        return {
          team,
          teams,
          created: idx < 0,
          displayName: resolveTeam(team, school).displayName,
        };
      }
    );
    res.json({ team: result.team, teams: result.teams });
  } catch (err) {
    sendError(res, err, "Impossible de sauvegarder l'équipe.");
  }
});

app.post('/api/admin/teams/merge', requireAdmin, async (req, res) => {
  try {
    const { sourceId, targetId } = req.body ?? {};
    if (!sourceId || !targetId) {
      res.status(400).json({ error: 'sourceId et targetId sont requis.' });
      return;
    }
    const merged = await withMutation(
      (r) => ({ label: "Fusion d'équipes", detail: `« ${r.sourceName} » fusionnée dans « ${r.targetName} »` }),
      'edit',
      () => mergeTeams(String(sourceId), String(targetId))
    );
    const data = await getAllData();
    res.json({ team: merged.team, data });
  } catch (err) {
    if (err instanceof UserError || !(err instanceof DataFileError)) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erreur de fusion.' });
      return;
    }
    sendError(res, err, 'Erreur de fusion.');
  }
});

app.delete('/api/admin/tournaments/:id', requireAdmin, async (req, res) => {
  try {
    const result = await withMutation(
      (r) => ({
        label: 'Résultats de tournoi supprimés',
        detail: r.removed ? `${r.removed.divisionName} — ${r.removed.dateLabel}` : String(req.params.id),
      }),
      'edit',
      async () => {
        const tournaments = await getTournaments();
        const removed = tournaments.find((t) => t.id === String(req.params.id));
        const filtered = tournaments.filter((t) => t.id !== String(req.params.id));
        if (removed) await saveTournaments(filtered);
        return { tournaments: filtered, removed };
      }
    );
    res.json({ tournaments: result.tournaments });
  } catch (err) {
    sendError(res, err, 'Impossible de supprimer ce tournoi.');
  }
});

// --- Admin Seasons ---

app.get('/api/admin/seasons', requireAdmin, async (_req, res) => {
  try {
    res.json({ seasons: await getSeasonSummaries() });
  } catch (err) {
    sendError(res, err, 'Impossible de lire les saisons.');
  }
});

async function respondWithSeasons(res: Response) {
  const [seasons, data] = await Promise.all([getSeasonSummaries(), getAllData()]);
  res.json({ seasons, data });
}

app.post('/api/admin/seasons', requireAdmin, async (req, res) => {
  try {
    await withMutation(
      (s) => ({ label: `Nouvelle saison « ${s.name} »`, detail: 'Saison créée et activée.' }),
      'season',
      () => createSeason(req.body?.name)
    );
    await respondWithSeasons(res);
  } catch (err) {
    sendError(res, err, 'Impossible de créer la saison.');
  }
});

app.put('/api/admin/seasons/:id', requireAdmin, async (req, res) => {
  try {
    await withMutation(
      (r) => ({ label: 'Saison renommée', detail: `« ${r.previousName} » → « ${r.season.name} »` }),
      'season',
      () => renameSeason(String(req.params.id), req.body?.name)
    );
    await respondWithSeasons(res);
  } catch (err) {
    sendError(res, err, 'Impossible de renommer la saison.');
  }
});

app.post('/api/admin/seasons/:id/activate', requireAdmin, async (req, res) => {
  try {
    await withMutation(
      (s) => `Saison active : « ${s.name} »`,
      'season',
      () => activateSeason(String(req.params.id))
    );
    await respondWithSeasons(res);
  } catch (err) {
    sendError(res, err, "Impossible d'activer la saison.");
  }
});

app.delete('/api/admin/seasons/:id', requireAdmin, async (req, res) => {
  try {
    await withMutation(
      (s) => `Saison « ${s.name} » supprimée`,
      'season',
      () => deleteSeason(String(req.params.id))
    );
    await respondWithSeasons(res);
  } catch (err) {
    sendError(res, err, 'Impossible de supprimer la saison.');
  }
});

// --- Admin Version History ---

app.get('/api/admin/history', requireAdmin, async (_req, res) => {
  try {
    const [snapshots, unrecordedChanges] = await Promise.all([listSnapshots(), getUnrecordedChanges()]);
    res.json({ snapshots, unrecordedChanges });
  } catch (err) {
    sendError(res, err, "Impossible de lire l'historique des versions.");
  }
});

app.post('/api/admin/history', requireAdmin, async (req, res) => {
  try {
    const raw = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
    const snapshot = await createCheckpoint(raw.slice(0, 120) || 'Point de sauvegarde manuel');
    res.json({ snapshot, snapshots: await listSnapshots() });
  } catch (err) {
    sendError(res, err, 'Impossible de créer le point de sauvegarde.');
  }
});

app.post('/api/admin/history/:id/restore', requireAdmin, async (req, res) => {
  try {
    await getSnapshot(String(req.params.id)).catch(() => {
      throw new UserError('Version introuvable.');
    });
    const restored = await restoreVersion(String(req.params.id));
    const [data, snapshots] = await Promise.all([getAllData(), listSnapshots()]);
    res.json({ restored, data, snapshots });
  } catch (err) {
    sendError(res, err, 'Impossible de restaurer cette version.');
  }
});

// Serve built frontend in production if dist/ exists
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

ensureInitialized()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`${SITE_NAME} API running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err instanceof DataFileError ? err.message : err);
    process.exit(1);
  });
