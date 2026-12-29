import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import type { ParsedPdfPayload, School, Team } from '../shared/types.js';
import { slugify } from '../shared/normalize.js';
import { parsePdfBuffer } from './pdfParsers.js';
import {
  commitParsedPayload,
  ensureInitialized,
  getAllData,
  getConfig,
  getSchools,
  getTeams,
  getTournaments,
  mergeTeams,
  saveConfig,
  saveSchools,
  saveTeams,
  saveTournaments,
} from './store.js';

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

// --- Public API ---

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/data', async (_req, res) => {
  try {
    const bundle = await getAllData();
    res.json(bundle);
  } catch (err) {
    console.error('GET /api/data error:', err);
    res.status(500).json({ error: 'Impossible de charger les données locales.' });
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
    const { seasonName, regionName, newPin } = req.body ?? {};
    const partial: Record<string, string> = {};
    if (typeof seasonName === 'string' && seasonName.trim()) partial.seasonName = seasonName.trim();
    if (typeof regionName === 'string' && regionName.trim()) partial.regionName = regionName.trim();
    if (typeof newPin === 'string' && newPin.trim().length >= 4) partial.adminPin = newPin.trim();
    const updated = await saveConfig(partial);
    const { adminPin: _p, ...publicCfg } = updated;
    res.json({ config: publicCfg });
  } catch (err) {
    console.error('Config update error:', err);
    res.status(500).json({ error: 'Impossible de mettre à jour la configuration.' });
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
        forcedTypeRaw === 'calendar' || forcedTypeRaw === 'standings' || forcedTypeRaw === 'results'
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
    const result = await commitParsedPayload(payload);
    const data = await getAllData();
    res.json({ ...result, data });
  } catch (err) {
    console.error('Commit import error:', err);
    res.status(500).json({
      error:
        err instanceof Error
          ? `Erreur lors de la sauvegarde : ${err.message}`
          : 'Erreur lors de la sauvegarde.',
    });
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
    const schools = await getSchools();
    const id = body.id?.trim() || slugify(body.name);
    const school: School = {
      id,
      name: body.name.trim(),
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
    const idx = schools.findIndex((s) => s.id === id);
    if (idx >= 0) schools[idx] = school;
    else schools.push(school);
    schools.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    await saveSchools(schools);
    res.json({ school, schools });
  } catch (err) {
    console.error('Save school error:', err);
    res.status(500).json({ error: "Impossible de sauvegarder l'école." });
  }
});

app.delete('/api/admin/schools/:id', requireAdmin, async (req, res) => {
  try {
    const schools = await getSchools();
    const filtered = schools.filter((s) => s.id !== req.params.id);
    await saveSchools(filtered);
    res.json({ schools: filtered });
  } catch (err) {
    console.error('Delete school error:', err);
    res.status(500).json({ error: "Impossible de supprimer l'école." });
  }
});

// --- Admin Teams CRUD & Merge ---

app.post('/api/admin/teams', requireAdmin, async (req, res) => {
  try {
    const body = req.body as Partial<Team>;
    const schoolId = body.schoolId?.trim() || undefined;
    const overrideName = body.name?.trim() || undefined;
    const overridePrimary = body.primaryColor?.trim() || undefined;
    const overrideSecondary = body.secondaryColor?.trim() || undefined;

    if (!body.divisionId?.trim()) {
      res.status(400).json({ error: "La catégorie de l'équipe est requise." });
      return;
    }
    if (!schoolId && !overrideName) {
      res.status(400).json({
        error: "Veuillez associer une école ou fournir un nom d'équipe.",
      });
      return;
    }

    const [schools, teams] = await Promise.all([getSchools(), getTeams()]);
    const school = schoolId ? schools.find((s) => s.id === schoolId) : undefined;
    const id =
      body.id?.trim() ||
      `${body.divisionId}__${slugify(overrideName || school?.name || 'equipe')}`;

    const team: Team = {
      id,
      divisionId: body.divisionId.trim(),
      schoolId,
      aliases: Array.isArray(body.aliases)
        ? body.aliases.map((a) => String(a).trim()).filter(Boolean)
        : [],
    };
    if (overrideName) team.name = overrideName;
    if (overridePrimary) team.primaryColor = overridePrimary;
    if (overrideSecondary) team.secondaryColor = overrideSecondary;

    const idx = teams.findIndex((t) => t.id === id);
    if (idx >= 0) teams[idx] = team;
    else teams.push(team);
    await saveTeams(teams);
    res.json({ team, teams });
  } catch (err) {
    console.error('Save team error:', err);
    res.status(500).json({ error: "Impossible de sauvegarder l'équipe." });
  }
});

app.post('/api/admin/teams/merge', requireAdmin, async (req, res) => {
  try {
    const { sourceId, targetId } = req.body ?? {};
    if (!sourceId || !targetId) {
      res.status(400).json({ error: 'sourceId et targetId sont requis.' });
      return;
    }
    const merged = await mergeTeams(String(sourceId), String(targetId));
    const data = await getAllData();
    res.json({ team: merged, data });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Erreur de fusion.' });
  }
});

app.delete('/api/admin/tournaments/:id', requireAdmin, async (req, res) => {
  try {
    const tournaments = await getTournaments();
    const filtered = tournaments.filter((t) => t.id !== req.params.id);
    await saveTournaments(filtered);
    res.json({ tournaments: filtered });
  } catch (err) {
    console.error('Delete tournament error:', err);
    res.status(500).json({ error: 'Impossible de supprimer ce tournoi.' });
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
      console.log(`VolleyScore API running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
