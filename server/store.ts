import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AppConfig,
  AppDataBundle,
  Division,
  DivisionStandings,
  ImportRecord,
  ParsedPdfPayload,
  RemoteImportOutcome,
  RemoteFile,
  RemoteScan,
  ScheduledTournament,
  School,
  SeasonInfo,
  SeasonSummary,
  SnapshotInfo,
  Team,
  TournamentResult,
  TournamentSchedule,
} from '../shared/types.js';
import {
  extractTeamSuffix,
  linkTeamToSchool,
  matchSchool,
  matchTeamInDivision,
  resolveTeam,
  slugify,
} from '../shared/normalize.js';
import { DEFAULT_SCHOOLS } from './defaultSchools.js';
import { DATA_DIR, fileExists, readJson, writeFileAtomic, writeJson } from './fsStore.js';
import { applySnapshot, withMutation } from './history.js';
import { parsePdfBuffer } from './pdfParsers.js';
import {
  CALENDAR_TARGET_ID,
  downloadPdf,
  isCalendarFileName,
  mapLimit,
  parseScheduleFileName,
  parseStandingsFileName,
  scanRemoteFiles,
  seasonYears,
  standingsLabel,
} from './rseqSource.js';

/** Validation problem to report to the admin (HTTP 400) rather than as a server failure. */
export class UserError extends Error {}

const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const SCHOOLS_FILE = path.join(DATA_DIR, 'schools.json');
const SEASONS_DIR = path.join(DATA_DIR, 'seasons');
const SEASONS_INDEX_FILE = path.join(SEASONS_DIR, 'index.json');

/**
 * Data owned by a season, stored in data/seasons/<seasonId>/<key>.json — except tournaments and
 * schedules, stored one file per tournament in data/seasons/<seasonId>/<key>/. Schools are shared by
 * all seasons.
 */
const SEASON_FILE_KEYS = ['divisions', 'teams', 'standings', 'tournaments', 'schedules', 'imports'] as const;
type SeasonFileKey = (typeof SEASON_FILE_KEYS)[number];
type SeasonDirKey = Extract<SeasonFileKey, 'tournaments' | 'schedules'>;
const isDirKey = (key: SeasonFileKey): key is SeasonDirKey => key === 'tournaments' || key === 'schedules';

const MAX_IMPORT_RECORDS = 200;
const DEFAULT_REGION = "RSEQ Cantons-de-l'Est";

interface SeasonsIndex {
  activeSeasonId: string;
  seasons: SeasonInfo[];
}

/** data/config.json — not versioned (holds the admin PIN). `seasonName` is legacy, only read by the migration. */
interface StoredConfig {
  regionName?: string;
  adminPin?: string;
  seasonName?: string;
}

const FALLBACK_PALETTE: Array<[string, string]> = [
  ['#1d4ed8', '#facc15'],
  ['#0f766e', '#f8fafc'],
  ['#b91c1c', '#fde047'],
  ['#6d28d9', '#f59e0b'],
  ['#15803d', '#fef08a'],
  ['#c2410c', '#1e293b'],
  ['#0369a1', '#38bdf8'],
  ['#be123c', '#fecdd3'],
];

function seasonFile(seasonId: string, key: SeasonFileKey): string {
  return path.join(SEASONS_DIR, seasonId, `${key}.json`);
}

/**
 * Tournament results and schedules are stored one file per tournament
 * (data/seasons/<id>/tournaments/<tournamentId>.json): a season holds 100+ tournaments, and an import
 * or correction should only touch (and version) its own file.
 */
function seasonDir(seasonId: string, key: SeasonDirKey): string {
  return path.join(SEASONS_DIR, seasonId, key);
}

function itemFileName(id: string): string {
  return `${id.replace(/[^A-Za-z0-9_-]+/g, '-')}.json`;
}

async function readItemFiles<T extends { id: string; date: string }>(seasonId: string, key: SeasonDirKey): Promise<T[]> {
  const dir = seasonDir(seasonId, key);
  let names: string[];
  try {
    names = (await fs.readdir(dir)).filter((n) => n.endsWith('.json'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
  const list = (await Promise.all(names.map((n) => readJson<T | null>(path.join(dir, n), null)))) as Array<T | null>;
  return list
    .filter((t): t is T => t !== null)
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

/** Writes only the items whose content changed and removes the files of deleted ones. */
async function writeItemFiles(seasonId: string, key: SeasonDirKey, items: Array<{ id: string }>): Promise<void> {
  const dir = seasonDir(seasonId, key);
  const wanted = new Map(items.map((t) => [itemFileName(t.id), `${JSON.stringify(t, null, 2)}\n`]));
  let existing: string[] = [];
  try {
    existing = (await fs.readdir(dir)).filter((n) => n.endsWith('.json'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  for (const name of existing) {
    if (!wanted.has(name)) await fs.rm(path.join(dir, name), { force: true });
  }
  for (const [name, content] of wanted) {
    const file = path.join(dir, name);
    if (existing.includes(name) && (await fs.readFile(file, 'utf-8')) === content) continue;
    await writeFileAtomic(file, content);
  }
}

function readSeason<T>(seasonId: string, key: SeasonFileKey): Promise<T[]> {
  if (isDirKey(key)) return readItemFiles(seasonId, key) as Promise<T[]>;
  return readJson<T[]>(seasonFile(seasonId, key), []);
}

function writeSeason<T>(seasonId: string, key: SeasonFileKey, data: T[]): Promise<void> {
  if (isDirKey(key)) return writeItemFiles(seasonId, key, data as Array<{ id: string }>);
  return writeJson(seasonFile(seasonId, key), data);
}

function defaultSeasonName(now = new Date()): string {
  const start = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return `Saison ${start}-${start + 1}`;
}

async function uniqueSeasonId(name: string, taken: string[]): Promise<string> {
  const base = slugify(name).replace(/^saison-/, '') || 'saison';
  let id = base;
  for (let i = 2; taken.includes(id) || (await fileExists(path.join(SEASONS_DIR, id))); i++) {
    id = `${base}-${i}`;
  }
  return id;
}

async function readSeasonsIndex(): Promise<SeasonsIndex> {
  const index = await readJson<SeasonsIndex | null>(SEASONS_INDEX_FILE, null);
  if (!index || !Array.isArray(index.seasons) || index.seasons.length === 0) {
    throw new Error('Aucune saison configurée (data/seasons/index.json manquant ou vide).');
  }
  return index;
}

function writeSeasonsIndex(index: SeasonsIndex): Promise<void> {
  return writeJson(SEASONS_INDEX_FILE, index);
}

function activeOf(index: SeasonsIndex): SeasonInfo {
  return index.seasons.find((s) => s.id === index.activeSeasonId) ?? index.seasons[index.seasons.length - 1];
}

export async function getActiveSeason(): Promise<SeasonInfo> {
  return activeOf(await readSeasonsIndex());
}

/** Results PDFs carry a date but no tournament number: take it from the division calendar. */
function inferTournamentNumber(division: Division | undefined, date: string): number | undefined {
  if (!date) return undefined;
  return division?.schedule.find((ev) => ev.date === date && !ev.isCRS)?.tournamentNumber;
}

/**
 * Brings data/ to the current layout. Idempotent; runs inside `withMutation` so every change it
 * makes is versioned: default config and schools, seasons index (moving the legacy flat files
 * into a first season), missing season files, team suffixes and tournament numbers on older results.
 */
async function ensureLayout(): Promise<string | undefined> {
  const actions: string[] = [];
  await fs.mkdir(DATA_DIR, { recursive: true });

  const config = await readJson<StoredConfig | null>(CONFIG_FILE, null);
  if (!config) {
    await writeJson(CONFIG_FILE, { regionName: DEFAULT_REGION, adminPin: process.env.ADMIN_PIN || '1234' });
  }
  if (!(await fileExists(SCHOOLS_FILE))) {
    await writeJson(SCHOOLS_FILE, DEFAULT_SCHOOLS);
    actions.push('écoles par défaut créées');
  }

  if (!(await fileExists(SEASONS_INDEX_FILE))) {
    const name = config?.seasonName?.trim() || defaultSeasonName();
    const id = await uniqueSeasonId(name, []);
    const legacyFiles: Array<[SeasonFileKey, string]> = [];
    for (const key of SEASON_FILE_KEYS) {
      const legacy = path.join(DATA_DIR, `${key}.json`);
      if (await fileExists(legacy)) {
        await readJson(legacy, []); // Refuse to migrate a corrupt file.
        legacyFiles.push([key, legacy]);
      }
    }
    for (const [key, legacy] of legacyFiles) {
      await writeFileAtomic(seasonFile(id, key), await fs.readFile(legacy));
      await fs.rm(legacy);
    }
    await writeSeasonsIndex({
      activeSeasonId: id,
      seasons: [{ id, name, createdAt: new Date().toISOString() }],
    });
    actions.push(
      legacyFiles.length
        ? `migration vers le format multi-saisons (saison « ${name} »)`
        : `saison « ${name} » créée`
    );
  }

  const index = await readSeasonsIndex();
  const schools = await getSchools();
  for (const season of index.seasons) {
    // Before one file per tournament, a season kept all its results in tournaments.json
    const legacyTournaments = seasonFile(season.id, 'tournaments');
    if (await fileExists(legacyTournaments)) {
      const legacy = await readJson<TournamentResult[]>(legacyTournaments, []);
      const current = await readItemFiles<TournamentResult>(season.id, 'tournaments');
      const ids = new Set(legacy.map((t) => t.id));
      await writeItemFiles(season.id, 'tournaments', [...legacy, ...current.filter((t) => !ids.has(t.id))]);
      await fs.rm(legacyTournaments);
      actions.push(`résultats répartis en un fichier par tournoi (${season.name})`);
    }
    for (const key of SEASON_FILE_KEYS) {
      if (isDirKey(key)) continue;
      if (!(await fileExists(seasonFile(season.id, key)))) await writeSeason(season.id, key, []);
    }
    const [divisions, tournaments, teams] = await Promise.all([
      readSeason<Division>(season.id, 'divisions'),
      readSeason<TournamentResult>(season.id, 'tournaments'),
      readSeason<Team>(season.id, 'teams'),
    ]);
    let converted = 0;
    for (const [i, team] of teams.entries()) {
      if (!team.name || !team.schoolId) continue;
      const school = schools.find((s) => s.id === team.schoolId);
      if (!school) continue;
      teams[i] = linkTeamToSchool(team, school);
      converted++;
    }
    if (converted) {
      await writeSeason(season.id, 'teams', teams);
      actions.push(`conversion de ${converted} nom(s) d'équipe en suffixes (${season.name})`);
    }

    let filled = 0;
    for (const t of tournaments) {
      if (t.tournamentNumber == null) {
        const n = inferTournamentNumber(divisions.find((d) => d.id === t.divisionId), t.date);
        if (n) {
          t.tournamentNumber = n;
          filled++;
        }
      }
    }
    if (filled) {
      await writeSeason(season.id, 'tournaments', tournaments);
      actions.push(`numéro de tournoi ajouté à ${filled} résultat(s) (${season.name})`);
    }
  }

  return actions.length ? actions.join(' · ') : undefined;
}

/** Prepares data/ at startup (migration, defaults) and makes sure the current state is versioned. */
export async function ensureInitialized(): Promise<void> {
  await withMutation(
    (actions: string | undefined) => ({ label: 'Mise à niveau des données', detail: actions }),
    'system',
    ensureLayout
  );
}

/** Puts back all data files as they were in a saved version. The current state stays in the history. */
export function restoreVersion(ref: string): Promise<SnapshotInfo> {
  return withMutation(
    (target: SnapshotInfo) => ({
      label: `Restauration de la version #${target.seq}`,
      detail: target.label,
      restoredFrom: target.id,
    }),
    'restore',
    async () => {
      const target = await applySnapshot(ref);
      await ensureLayout();
      return target;
    }
  );
}

export async function getConfig(): Promise<AppConfig> {
  const cfg = await readJson<StoredConfig>(CONFIG_FILE, {});
  return {
    regionName: cfg.regionName || DEFAULT_REGION,
    adminPin: process.env.ADMIN_PIN || cfg.adminPin || '1234',
  };
}

export async function saveConfig(partial: Partial<AppConfig>): Promise<AppConfig> {
  const current = await readJson<StoredConfig>(CONFIG_FILE, {});
  await writeJson(CONFIG_FILE, { ...current, ...partial });
  return getConfig();
}

export async function getSchools(): Promise<School[]> {
  return readJson<School[]>(SCHOOLS_FILE, DEFAULT_SCHOOLS);
}

export async function saveSchools(schools: School[]): Promise<void> {
  await writeJson(SCHOOLS_FILE, schools);
}

export async function getTeams(): Promise<Team[]> {
  return readSeason<Team>((await getActiveSeason()).id, 'teams');
}

export async function saveTeams(teams: Team[]): Promise<void> {
  await writeSeason((await getActiveSeason()).id, 'teams', teams);
}

export async function getTournaments(): Promise<TournamentResult[]> {
  return readSeason<TournamentResult>((await getActiveSeason()).id, 'tournaments');
}

export async function saveTournaments(tournaments: TournamentResult[]): Promise<void> {
  await writeSeason((await getActiveSeason()).id, 'tournaments', tournaments);
}

export async function getAllData(): Promise<AppDataBundle> {
  const [config, index, schools] = await Promise.all([getConfig(), readSeasonsIndex(), getSchools()]);
  const season = activeOf(index);
  const [divisions, teams, standings, tournaments, schedules, imports] = await Promise.all([
    readSeason<Division>(season.id, 'divisions'),
    readSeason<Team>(season.id, 'teams'),
    readSeason<DivisionStandings>(season.id, 'standings'),
    readSeason<TournamentResult>(season.id, 'tournaments'),
    readSeason<TournamentSchedule>(season.id, 'schedules'),
    readSeason<ImportRecord>(season.id, 'imports'),
  ]);
  const dataUpdatedAt = [
    ...tournaments.map((t) => t.importedAt),
    ...standings.map((s) => s.updatedAt),
    ...schedules.map((s) => s.importedAt),
    ...imports.map((i) => i.importedAt),
  ].reduce<string | undefined>((latest, iso) => {
    const time = Date.parse(iso);
    return Number.isFinite(time) && (!latest || time > Date.parse(latest)) ? iso : latest;
  }, undefined);
  const calendarUpdatedAt = imports
    .filter((i) => i.type === 'calendar')
    .reduce<string | undefined>((latest, i) => {
      const time = Date.parse(i.importedAt);
      return Number.isFinite(time) && (!latest || time > Date.parse(latest)) ? i.importedAt : latest;
    }, undefined);
  return {
    config: { regionName: config.regionName, seasonId: season.id, seasonName: season.name },
    seasons: index.seasons,
    schools,
    divisions,
    teams,
    standings,
    tournaments,
    // Once the results are in, the schedule of a tournament is only kept on disk
    schedules: schedules.filter((s) => !tournaments.some((t) => t.id === s.id)),
    imports,
    dataUpdatedAt,
    calendarUpdatedAt,
  };
}

// --- Seasons -------------------------------------------------------------------

export async function getSeasonSummaries(): Promise<SeasonSummary[]> {
  const index = await readSeasonsIndex();
  const activeId = activeOf(index).id;
  return Promise.all(
    index.seasons.map(async (season) => {
      const [divisions, teams, tournaments, standings] = await Promise.all(
        (['divisions', 'teams', 'tournaments', 'standings'] as const).map((key) =>
          readSeason<unknown>(season.id, key)
        )
      );
      return {
        ...season,
        active: season.id === activeId,
        divisions: divisions.length,
        teams: teams.length,
        tournaments: tournaments.length,
        standings: standings.length,
      };
    })
  );
}

function findSeason(index: SeasonsIndex, id: string): SeasonInfo {
  const season = index.seasons.find((s) => s.id === id);
  if (!season) throw new UserError('Saison introuvable.');
  return season;
}

function cleanSeasonName(name: unknown, index: SeasonsIndex, exceptId?: string): string {
  const clean = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (!clean) throw new UserError('Le nom de la saison est requis.');
  if (clean.length > 60) throw new UserError('Le nom de la saison est trop long (60 caractères max).');
  if (index.seasons.some((s) => s.id !== exceptId && s.name.toLowerCase() === clean.toLowerCase())) {
    throw new UserError(`Une saison s'appelle déjà « ${clean} ».`);
  }
  return clean;
}

/** Creates an empty season and makes it active. Other seasons are left untouched. */
export async function createSeason(name: unknown): Promise<SeasonInfo> {
  const index = await readSeasonsIndex();
  const clean = cleanSeasonName(name, index);
  const season: SeasonInfo = {
    id: await uniqueSeasonId(clean, index.seasons.map((s) => s.id)),
    name: clean,
    createdAt: new Date().toISOString(),
  };
  for (const key of SEASON_FILE_KEYS) await writeSeason(season.id, key, []);
  await writeSeasonsIndex({ activeSeasonId: season.id, seasons: [...index.seasons, season] });
  return season;
}

export async function activateSeason(id: string): Promise<SeasonInfo> {
  const index = await readSeasonsIndex();
  const season = findSeason(index, id);
  await writeSeasonsIndex({ ...index, activeSeasonId: season.id });
  return season;
}

export async function renameSeason(
  id: string,
  name: unknown
): Promise<{ season: SeasonInfo; previousName: string }> {
  const index = await readSeasonsIndex();
  const season = findSeason(index, id);
  const updated = { ...season, name: cleanSeasonName(name, index, id) };
  await writeSeasonsIndex({
    ...index,
    seasons: index.seasons.map((s) => (s.id === id ? updated : s)),
  });
  return { season: updated, previousName: season.name };
}

/** Only an empty, inactive season (e.g. created by mistake) can be deleted. */
export async function deleteSeason(id: string): Promise<SeasonInfo> {
  const index = await readSeasonsIndex();
  const season = findSeason(index, id);
  if (season.id === activeOf(index).id) throw new UserError('Impossible de supprimer la saison active.');
  const summary = (await getSeasonSummaries()).find((s) => s.id === id);
  if (summary && (summary.divisions || summary.teams || summary.tournaments || summary.standings)) {
    throw new UserError('Seules les saisons vides peuvent être supprimées : celle-ci contient des données.');
  }
  await fs.rm(path.join(SEASONS_DIR, season.id), { recursive: true, force: true });
  await writeSeasonsIndex({ ...index, seasons: index.seasons.filter((s) => s.id !== id) });
  return season;
}

function createTeamRecord(
  divisionId: string,
  rawName: string,
  schools: School[],
  existingIndex: number
): Team {
  const cleanName = rawName.trim();
  const school = matchSchool(cleanName, schools);
  if (school) {
    const suffix = extractTeamSuffix(cleanName, school);
    return {
      id: `${divisionId}__${slugify(cleanName)}`,
      divisionId,
      schoolId: school.id,
      aliases: suffix ? [cleanName] : [],
      suffix,
    };
  }

  // Fallback when no school is matched yet
  const [fallbackPrimary, fallbackSecondary] =
    FALLBACK_PALETTE[existingIndex % FALLBACK_PALETTE.length];
  return {
    id: `${divisionId}__${slugify(cleanName)}`,
    divisionId,
    name: cleanName,
    primaryColor: fallbackPrimary,
    secondaryColor: fallbackSecondary,
    aliases: [],
  };
}

function ensureTeamInList(
  divisionId: string,
  rawName: string,
  teams: Team[],
  schools: School[]
): Team {
  const cleanName = rawName.trim();
  const existing = matchTeamInDivision(cleanName, divisionId, teams, schools);
  if (existing) {
    const school = existing.schoolId ? schools.find((s) => s.id === existing.schoolId) : undefined;
    const isInheritedName = school && !existing.suffix && !extractTeamSuffix(cleanName, school);
    if (
      !isInheritedName &&
      existing.name?.toLowerCase() !== cleanName.toLowerCase() &&
      !existing.aliases.some((a) => a.toLowerCase() === cleanName.toLowerCase())
    ) {
      existing.aliases.push(cleanName);
    }
    return existing;
  }
  const created = createTeamRecord(divisionId, cleanName, schools, teams.length);
  teams.push(created);
  return created;
}

const IMPORT_LABELS: Record<ParsedPdfPayload['type'], string> = {
  calendar: 'Import du calendrier',
  standings: 'Import du classement',
  results: 'Import des résultats',
  schedule: "Import de l'horaire",
};

type CalendarPayload = Extract<ParsedPdfPayload, { type: 'calendar' }>;

/** plural(3, 'tournoi modifié', 'tournois modifiés') → "3 tournois modifiés" */
function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n > 1 ? pluralForm : singular}`;
}

const frenchDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-CA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * A calendar of another season (or sport) would replace the whole schedule: returns why it must be
 * refused, or a warning when only some of its dates fall outside the active season.
 */
function checkCalendarSeason(
  payload: CalendarPayload,
  season: SeasonInfo,
  divisions: Division[]
): { error?: string; warning?: string } {
  if (payload.divisions.length === 0) return { error: `Aucune catégorie trouvée dans ${payload.fileName}.` };
  if (divisions.length > 0 && !payload.divisions.some((p) => divisions.some((d) => d.id === p.division.id))) {
    return { error: `${payload.fileName} ne contient aucune catégorie de la saison active (${season.name}).` };
  }
  const years = seasonYears(season.id) ?? seasonYears(season.name);
  const dates = [...new Set(payload.divisions.flatMap((p) => p.division.schedule.map((ev) => ev.date)))]
    .filter(Boolean)
    .sort();
  if (!years || dates.length === 0) return {};
  const outside = dates.filter((d) => d < `${years[0]}-07-01` || d > `${years[1]}-06-30`);
  if (outside.length === dates.length) {
    // A season runs from the summer to the next one
    const first = Number(dates[0].slice(0, 4)) - (Number(dates[0].slice(5, 7)) < 7 ? 1 : 0);
    return {
      error:
        `${payload.fileName} est le calendrier de la saison ${first}-${first + 1} ` +
        `(tournois du ${frenchDate(dates[0])} au ${frenchDate(dates[dates.length - 1])}), ` +
        `pas de la saison active (${years[0]}-${years[1]}).`,
    };
  }
  return outside.length > 0
    ? { warning: `Dates hors de la saison ${years[0]}-${years[1]} : ${outside.map(frenchDate).join(', ')}.` }
    : {};
}

/** Tournaments added, removed or changed (date, sections, host schools) from one schedule to the next. */
function countScheduleChanges(before: ScheduledTournament[], after: ScheduledTournament[]): number {
  const byKey = (schedule: ScheduledTournament[]) =>
    new Map(
      schedule.map((ev) => [
        ev.isCRS ? 'crs' : `t${ev.tournamentNumber ?? ev.id}`,
        JSON.stringify([ev.date, ev.dateLabel, ev.notes ?? '', ev.venues.map((v) => [v.sectionsLabel, v.hostName])]),
      ])
    );
  const previous = byKey(before);
  const next = byKey(after);
  return [...new Set([...previous.keys(), ...next.keys()])].filter((k) => previous.get(k) !== next.get(k)).length;
}

/** Saves a reviewed PDF import into the active season, as one versioned change. */
export function importPayload(payload: ParsedPdfPayload): Promise<{
  summary: string;
  importRecord: ImportRecord;
}> {
  if (!IMPORT_LABELS[payload.type]) throw new UserError("Type d'import invalide.");
  return withMutation(
    (r) => ({ label: `${IMPORT_LABELS[payload.type]} (${payload.fileName})`, detail: r.summary }),
    'import',
    () => commitParsedPayload(payload)
  );
}

async function commitParsedPayload(payload: ParsedPdfPayload): Promise<{
  summary: string;
  importRecord: ImportRecord;
}> {
  const season = await getActiveSeason();
  const seasonId = season.id;
  const [schools, divisions, teams, standings, tournaments, schedules, imports] = await Promise.all([
    getSchools(),
    readSeason<Division>(seasonId, 'divisions'),
    readSeason<Team>(seasonId, 'teams'),
    readSeason<DivisionStandings>(seasonId, 'standings'),
    readSeason<TournamentResult>(seasonId, 'tournaments'),
    readSeason<TournamentSchedule>(seasonId, 'schedules'),
    readSeason<ImportRecord>(seasonId, 'imports'),
  ]);

  let summary = '';
  let divisionIdForLog: string | undefined;

  if (payload.type === 'calendar') {
    const check = checkCalendarSeason(payload, season, divisions);
    if (check.error) throw new UserError(check.error);
    let newDivisions = 0;
    let changedTournaments = 0;
    let teamsAdded = 0;
    for (const item of payload.divisions) {
      const previous = divisions.find((d) => d.id === item.division.id);
      const previousHosts = new Map(
        previous?.schedule.flatMap((ev) => ev.venues.map((v) => [v.hostName, v.hostSchoolId] as const))
      );
      const div: Division = {
        ...item.division,
        // Uploaded by hand: only the file name is known
        sourceFile: item.division.sourceFile ?? payload.fileName,
        schedule: item.division.schedule.map((ev) => ({
          ...ev,
          venues: ev.venues.map((v) => ({
            ...v,
            hostSchoolId: v.hostSchoolId || matchSchool(v.hostName, schools)?.id || previousHosts.get(v.hostName),
          })),
        })),
      };
      if (previous) changedTournaments += countScheduleChanges(previous.schedule, div.schedule);
      else newDivisions++;

      // Ensure all teams exist
      const beforeCount = teams.length;
      for (const tName of item.teamNames) {
        ensureTeamInList(div.id, tName, teams, schools);
      }
      teamsAdded += teams.length - beforeCount;

      const idx = divisions.findIndex((d) => d.id === div.id);
      if (idx >= 0) {
        divisions[idx] = div;
      } else {
        divisions.push(div);
      }
    }

    await Promise.all([
      writeSeason(seasonId, 'divisions', divisions),
      writeSeason(seasonId, 'teams', teams),
    ]);
    const replaced = payload.divisions.length - newDivisions;
    const details = [
      newDivisions > 0 && plural(newDivisions, 'nouvelle catégorie', 'nouvelles catégories'),
      replaced > 0 &&
        (changedTournaments > 0
          ? plural(changedTournaments, 'tournoi modifié', 'tournois modifiés')
          : 'horaire inchangé'),
      teamsAdded > 0 && plural(teamsAdded, 'nouvelle équipe', 'nouvelles équipes'),
    ].filter(Boolean);
    summary =
      `${plural(payload.divisions.length, 'catégorie importée', 'catégories importées')} depuis le calendrier maître` +
      `${details.length > 0 ? ` (${details.join(', ')})` : ''}.`;
  } else if (payload.type === 'standings') {
    const st = { ...payload.standings, updatedAt: new Date().toISOString() };
    divisionIdForLog = st.divisionId;

    // Ensure division exists
    if (!divisions.some((d) => d.id === st.divisionId)) {
      divisions.push({
        id: st.divisionId,
        name: st.divisionName,
        level: st.divisionName.split(' ')[0] || 'Autre',
        gender: st.divisionName.includes('Masculin') ? 'Masculin' : 'Féminin',
        divisionLabel: st.divisionName.match(/D\d+(?:\s+Niveau\s+\d+)?/i)?.[0] || 'D3',
        teamCount: st.rows.length,
        format: {},
        initialSections: {},
        schedule: [],
      });
    }

    // Link each standing row to a canonical team
    st.rows = st.rows.map((row) => {
      const team = ensureTeamInList(st.divisionId, row.teamName, teams, schools);
      return {
        ...row,
        teamId: team.id,
        teamName: row.teamName.trim(),
      };
    });

    // One standings table is kept per tournament ("après 1er tournoi", "après 2e tournoi"…);
    // re-importing the same tournament replaces it.
    const idx = standings.findIndex(
      (s) => s.divisionId === st.divisionId && s.tournamentNumber === st.tournamentNumber
    );
    if (idx >= 0) {
      standings[idx] = st;
    } else {
      standings.push(st);
    }
    standings.sort(
      (a, b) => a.divisionId.localeCompare(b.divisionId) || a.tournamentNumber - b.tournamentNumber
    );

    await Promise.all([
      writeSeason(seasonId, 'divisions', divisions),
      writeSeason(seasonId, 'teams', teams),
      writeSeason(seasonId, 'standings', standings),
    ]);
    summary = `Classement ${st.divisionName} (${st.label}) mis à jour (${st.rows.length} équipes).`;
  } else if (payload.type === 'results') {
    const tr = { ...payload.tournament, importedAt: new Date().toISOString() };
    divisionIdForLog = tr.divisionId;

    const venueSchool = matchSchool(tr.venueName, schools);
    tr.venueSchoolId = tr.venueSchoolId || venueSchool?.id;

    // Ensure division exists
    if (!divisions.some((d) => d.id === tr.divisionId)) {
      divisions.push({
        id: tr.divisionId,
        name: tr.divisionName,
        level: tr.divisionName.split(' ')[0] || 'Autre',
        gender: tr.divisionName.includes('Masculin') ? 'Masculin' : 'Féminin',
        divisionLabel: tr.divisionName.match(/D\d+(?:\s+Niveau\s+\d+)?/i)?.[0] || 'D3',
        teamCount: tr.sections.reduce((acc, s) => acc + s.teams.length, 0),
        format: {},
        initialSections: {},
        schedule: [],
      });
    }

    if (tr.tournamentNumber == null) {
      tr.tournamentNumber = inferTournamentNumber(
        divisions.find((d) => d.id === tr.divisionId),
        tr.date
      );
    }

    // Match all teams inside sections, matches, and finals
    tr.sections = tr.sections.map((sec) => {
      const slotToTeam = new Map<number, Team>();
      const resolvedTeams = sec.teams.map((st) => {
        const team = ensureTeamInList(tr.divisionId, st.teamName, teams, schools);
        slotToTeam.set(st.slot, team);
        return { ...st, teamId: team.id };
      });
      const resolvedMatches = sec.matches.map((m) => {
        const tA = slotToTeam.get(m.teamASlot) ?? ensureTeamInList(tr.divisionId, m.teamAName, teams, schools);
        const tB = slotToTeam.get(m.teamBSlot) ?? ensureTeamInList(tr.divisionId, m.teamBName, teams, schools);
        const scA = tA.schoolId ? schools.find((s) => s.id === tA.schoolId) : undefined;
        const scB = tB.schoolId ? schools.find((s) => s.id === tB.schoolId) : undefined;
        return {
          ...m,
          teamAId: tA.id,
          teamAName: m.teamAName || resolveTeam(tA, scA).name,
          teamBId: tB.id,
          teamBName: m.teamBName || resolveTeam(tB, scB).name,
        };
      });
      const byName = new Map(sec.teams.map((st) => [st.teamName, slotToTeam.get(st.slot)]));
      const resolvedFinals = sec.finals.map((f) => {
        const tA = byName.get(f.teamAName) ?? ensureTeamInList(tr.divisionId, f.teamAName, teams, schools);
        const tB = byName.get(f.teamBName) ?? ensureTeamInList(tr.divisionId, f.teamBName, teams, schools);
        let setsA = 0;
        let setsB = 0;
        for (const s of f.sets) {
          if (s.a > s.b) setsA++;
          else if (s.b > s.a) setsB++;
        }
        return {
          ...f,
          teamAId: tA.id,
          teamBId: tB.id,
          winnerSide: setsA > setsB ? ('A' as const) : setsB > setsA ? ('B' as const) : f.winnerSide,
        };
      });
      return {
        ...sec,
        venueSchoolId:
          sec.venueSchoolId ||
          (sec.venueName === tr.venueName ? tr.venueSchoolId : matchSchool(sec.venueName ?? '', schools)?.id),
        teams: resolvedTeams,
        matches: resolvedMatches,
        finals: resolvedFinals,
      };
    });

    const idx = tournaments.findIndex((t) => t.id === tr.id);
    if (idx >= 0) {
      tournaments[idx] = tr;
    } else {
      tournaments.push(tr);
    }
    tournaments.sort((a, b) => b.date.localeCompare(a.date));

    await Promise.all([
      writeSeason(seasonId, 'divisions', divisions),
      writeSeason(seasonId, 'teams', teams),
      writeSeason(seasonId, 'tournaments', tournaments),
    ]);
    summary = `Résultats ${tr.divisionName} du ${tr.dateLabel} (${tr.sections.length} sections) sauvegardés.`;
  } else if (payload.type === 'schedule') {
    const sc: TournamentSchedule = { ...payload.schedule, importedAt: new Date().toISOString() };
    divisionIdForLog = sc.divisionId;
    if (!sc.date) throw new UserError(`Date du tournoi introuvable dans ${payload.fileName}.`);
    const division = divisions.find((d) => d.id === sc.divisionId);
    if (!division) {
      throw new UserError(
        `La catégorie ${sc.divisionName} n'existe pas dans la saison active : importez d'abord le calendrier maître.`
      );
    }
    if (sc.tournamentNumber == null) sc.tournamentNumber = inferTournamentNumber(division, sc.date);

    // Teams are only linked, never created: the names of a schedule are often shortened
    const unmatched: string[] = [];
    sc.venues = sc.venues.map((v) => ({
      ...v,
      venueSchoolId: v.venueSchoolId || matchSchool(v.venueName, schools)?.id,
      sections: v.sections.map((s) => ({
        ...s,
        teams: s.teams.map((t) => {
          const team = matchTeamInDivision(t.teamName, sc.divisionId, teams, schools);
          if (!team) unmatched.push(t.teamName);
          return { ...t, teamId: team?.id };
        }),
      })),
    }));

    const idx = schedules.findIndex((s) => s.id === sc.id);
    if (idx >= 0) {
      schedules[idx] = sc;
    } else {
      schedules.push(sc);
    }
    schedules.sort((a, b) => a.date.localeCompare(b.date) || a.divisionId.localeCompare(b.divisionId));

    await writeSeason(seasonId, 'schedules', schedules);
    const games = sc.venues.reduce((n, v) => n + v.games.length, 0);
    summary =
      `Horaire ${sc.divisionName} du ${sc.dateLabel || frenchDate(sc.date)} ` +
      `(${plural(games, 'match', 'matchs')}, ${plural(sc.venues.length, 'école', 'écoles')}) sauvegardé.` +
      (unmatched.length > 0
        ? ` ${plural(unmatched.length, 'équipe non reconnue', 'équipes non reconnues')} : ${unmatched.join(', ')}.`
        : '');
  }

  const importRecord: ImportRecord = {
    id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: payload.type,
    fileName: payload.fileName,
    divisionId: divisionIdForLog,
    summary,
    importedAt: new Date().toISOString(),
  };
  if (payload.type === 'results' && payload.tournament.sourceUrl) importRecord.sourceUrl = payload.tournament.sourceUrl;
  if (payload.type === 'standings' && payload.standings.sourceUrl) importRecord.sourceUrl = payload.standings.sourceUrl;
  if (payload.type === 'schedule' && payload.schedule.sourceUrl) importRecord.sourceUrl = payload.schedule.sourceUrl;
  const calendarUrl = payload.type === 'calendar' ? payload.divisions.find((p) => p.division.sourceUrl)?.division.sourceUrl : undefined;
  if (calendarUrl) importRecord.sourceUrl = calendarUrl;
  imports.unshift(importRecord);
  await writeSeason(seasonId, 'imports', imports.slice(0, MAX_IMPORT_RECORDS));

  return { summary, importRecord };
}

/** Compares the master calendar, results, standings and schedule PDFs published on the RSEQ website with the stored data. */
export async function scanRseqFiles(): Promise<RemoteScan> {
  const season = await getActiveSeason();
  const [divisions, tournaments, standings, schedules, imports] = await Promise.all([
    readSeason<Division>(season.id, 'divisions'),
    readSeason<TournamentResult>(season.id, 'tournaments'),
    readSeason<DivisionStandings>(season.id, 'standings'),
    readSeason<TournamentSchedule>(season.id, 'schedules'),
    readSeason<ImportRecord>(season.id, 'imports'),
  ]);
  return scanRemoteFiles(season, { divisions, tournaments, standings, schedules, imports });
}

type RemoteFileRef = Pick<RemoteFile, 'kind' | 'url' | 'fileName' | 'uploadedAt'> & Partial<RemoteFile>;

/** The scanned file for an URL, or what its name tells when the media library did not list it. */
function remoteFileFor(url: string, scan: RemoteScan): RemoteFileRef {
  const known = scan.files.find((f) => f.url === url);
  if (known) return known;
  const fileName = decodeURIComponent(url.split('/').pop() ?? url);
  const uploadedAt = new Date().toISOString();
  if (isCalendarFileName(fileName)) return { kind: 'calendar', url, fileName, uploadedAt, targetId: CALENDAR_TARGET_ID };
  if (parseScheduleFileName(fileName)) return { kind: 'schedule', url, fileName, uploadedAt };
  const standings = parseStandingsFileName(fileName);
  return {
    kind: standings ? 'standings' : 'results',
    url,
    fileName,
    uploadedAt,
    tournamentNumber: standings?.tournamentNumber,
  };
}

/**
 * Downloads and parses the master calendar from the RSEQ website, tagging every division with its
 * origin so that the next scan knows which version is imported.
 */
export async function parseRemoteCalendar(
  file: Pick<RemoteFile, 'url' | 'fileName' | 'uploadedAt'>
): Promise<ParsedPdfPayload> {
  const payload = await parsePdfBuffer(await downloadPdf(file.url), file.fileName, 'calendar');
  if (payload.type !== 'calendar') throw new UserError(`${file.fileName} n'est pas un calendrier maître.`);
  const season = await getActiveSeason();
  const check = checkCalendarSeason(payload, season, await readSeason<Division>(season.id, 'divisions'));
  if (check.error) throw new UserError(check.error);
  if (check.warning) payload.warnings.push(check.warning);
  for (const { division } of payload.divisions) {
    division.sourceFile = file.fileName;
    division.sourceUrl = file.url;
    division.sourceUploadedAt = file.uploadedAt;
  }
  return payload;
}

/** Downloads and parses a results PDF from the RSEQ website, tagging it with its origin. */
export async function parseRemoteResults(
  file: Pick<RemoteFile, 'url' | 'fileName' | 'uploadedAt' | 'divisionId' | 'date'>
): Promise<ParsedPdfPayload> {
  const payload = await parsePdfBuffer(await downloadPdf(file.url), file.fileName, 'results');
  if (payload.type !== 'results') throw new UserError(`${file.fileName} n'est pas une feuille de résultats.`);
  const t = payload.tournament;
  if (!t.date && file.date && t.divisionId === file.divisionId) {
    t.date = file.date;
    t.id = `${t.divisionId}__${file.date}`;
    payload.warnings.push('Date absente du PDF, déduite du nom du fichier.');
  } else if (file.divisionId && file.date && t.id !== `${file.divisionId}__${file.date}`) {
    payload.warnings.push(
      `Le PDF indique ${t.divisionName || '?'} du ${t.date || '?'}, alors que le nom du fichier correspond à ${file.divisionId} du ${file.date}.`
    );
  }
  if (t.sections.every((s) => s.teams.length === 0)) {
    throw new UserError(`Aucune équipe trouvée dans ${file.fileName}.`);
  }
  t.sourceFile = file.fileName;
  t.sourceUrl = file.url;
  t.sourceUploadedAt = file.uploadedAt;
  return payload;
}

/**
 * Downloads and parses a standings PDF from the RSEQ website, tagging it with its origin.
 * RSEQ sometimes forgets to update the title of a reused template, so the division and the
 * tournament number of the file name win over the PDF content.
 */
export async function parseRemoteStandings(
  file: Pick<RemoteFile, 'url' | 'fileName' | 'uploadedAt' | 'divisionId' | 'divisionName' | 'tournamentNumber'>
): Promise<ParsedPdfPayload> {
  const payload = await parsePdfBuffer(await downloadPdf(file.url), file.fileName, 'standings');
  if (payload.type !== 'standings') throw new UserError(`${file.fileName} n'est pas un classement.`);
  const st = payload.standings;
  if (st.rows.length === 0) throw new UserError(`Aucune équipe trouvée dans ${file.fileName}.`);
  if (file.divisionId && file.divisionName && st.divisionId !== file.divisionId) {
    payload.warnings.push(
      `Le PDF est titré « ${st.divisionName} », alors que le nom du fichier correspond à ${file.divisionName} : le nom du fichier est retenu.`
    );
    st.divisionId = file.divisionId;
    st.divisionName = file.divisionName;
  }
  if (file.tournamentNumber && st.tournamentNumber !== file.tournamentNumber) {
    payload.warnings.push(
      `Le PDF indique « ${st.label} », alors que le nom du fichier indique le tournoi ${file.tournamentNumber} : le nom du fichier est retenu.`
    );
    st.tournamentNumber = file.tournamentNumber;
    st.label = standingsLabel(file.tournamentNumber);
  }
  st.sourceFile = file.fileName;
  st.sourceUrl = file.url;
  st.sourceUploadedAt = file.uploadedAt;
  return payload;
}

/**
 * Downloads and parses the schedule of an upcoming tournament from the RSEQ website, tagging it with
 * its origin. The date of the PDF wins; the file name only fills it in when it is missing.
 */
export async function parseRemoteSchedule(
  file: Pick<RemoteFile, 'url' | 'fileName' | 'uploadedAt' | 'divisionId' | 'date'>
): Promise<ParsedPdfPayload> {
  const payload = await parsePdfBuffer(await downloadPdf(file.url), file.fileName, 'schedule');
  if (payload.type !== 'schedule') throw new UserError(`${file.fileName} n'est pas un horaire de tournoi.`);
  const sc = payload.schedule;
  if (!sc.date && file.date && sc.divisionId === file.divisionId) {
    sc.date = file.date;
    sc.id = `${sc.divisionId}__${file.date}`;
    sc.dateLabel = frenchDate(file.date);
    payload.warnings.push('Date absente du PDF, déduite du nom du fichier.');
  } else if (file.divisionId && file.date && sc.id !== `${file.divisionId}__${file.date}`) {
    payload.warnings.push(
      `Le PDF indique ${sc.divisionName || '?'} du ${sc.date || '?'}, alors que le nom du fichier correspond à ${file.divisionId} du ${file.date}.`
    );
  }
  if (sc.venues.every((v) => v.games.length === 0)) {
    throw new UserError(`Aucun match trouvé dans ${file.fileName}.`);
  }
  sc.sourceFile = file.fileName;
  sc.sourceUrl = file.url;
  sc.sourceUploadedAt = file.uploadedAt;
  return payload;
}

const parseRemoteFileRef = (file: RemoteFileRef) =>
  file.kind === 'calendar'
    ? parseRemoteCalendar(file)
    : file.kind === 'standings'
      ? parseRemoteStandings(file)
      : file.kind === 'schedule'
        ? parseRemoteSchedule(file)
        : parseRemoteResults(file);

/** Downloads and parses one RSEQ file for review (nothing is saved). */
export async function parseRemoteFile(url: string): Promise<ParsedPdfPayload> {
  return parseRemoteFileRef(remoteFileFor(url, await scanRseqFiles()));
}

/**
 * Imports several RSEQ files (master calendar, results, standings, schedules) at once. Files are
 * downloaded and parsed first; the ones that parsed correctly are then saved as a single versioned change.
 */
export async function importRseqFiles(urls: string[]): Promise<RemoteImportOutcome[]> {
  const scan = await scanRseqFiles();
  const parsed = await mapLimit(urls, 4, async (url) => {
    const file = remoteFileFor(url, scan);
    const outcome: RemoteImportOutcome = { url, fileName: file.fileName, ok: false, warnings: [] };
    try {
      const payload = await parseRemoteFileRef(file);
      outcome.warnings = payload.warnings;
      return { outcome, payload, uploadedAt: file.uploadedAt };
    } catch (err) {
      outcome.error = err instanceof Error ? err.message : String(err);
      return { outcome };
    }
  });
  const outcomes = parsed.map((p) => p.outcome);
  const ready = parsed.filter(
    (p): p is { outcome: RemoteImportOutcome; payload: ParsedPdfPayload; uploadedAt: string } => !!p.payload
  );
  if (ready.length === 0) return outcomes;

  const count = (type: ParsedPdfPayload['type']) => ready.filter((r) => r.payload.type === type).length;
  const calendarCount = count('calendar');
  const resultsCount = count('results');
  const standingsCount = count('standings');
  const schedulesCount = count('schedule');
  const parts = [
    calendarCount > 0 && (calendarCount > 1 ? `${calendarCount} calendriers maîtres` : 'calendrier maître'),
    resultsCount > 0 && plural(resultsCount, 'résultat', 'résultats'),
    standingsCount > 0 && plural(standingsCount, 'classement', 'classements'),
    schedulesCount > 0 && plural(schedulesCount, 'horaire', 'horaires'),
  ].filter((p): p is string => !!p);
  const what = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}` : parts[0];
  await withMutation(
    {
      label: `Import RSEQ (${what})`,
      detail: ready.map((r) => r.outcome.fileName).join(', '),
    },
    'import',
    async () => {
      // The calendar first (it may add divisions and teams), then oldest first so that a correction
      // (newer upload) wins over the original
      ready.sort(
        (a, b) =>
          Number(b.payload.type === 'calendar') - Number(a.payload.type === 'calendar') ||
          a.uploadedAt.localeCompare(b.uploadedAt)
      );
      for (const { outcome, payload } of ready) {
        const { summary } = await commitParsedPayload(payload);
        outcome.ok = true;
        outcome.summary = summary;
      }
    }
  );
  return outcomes;
}

export async function mergeTeams(
  sourceId: string,
  targetId: string
): Promise<{ team: Team; sourceName: string; targetName: string }> {
  if (sourceId === targetId) throw new UserError('Les deux équipes doivent être différentes.');
  const seasonId = (await getActiveSeason()).id;
  const [schools, teams, standings, tournaments, schedules] = await Promise.all([
    getSchools(),
    readSeason<Team>(seasonId, 'teams'),
    readSeason<DivisionStandings>(seasonId, 'standings'),
    readSeason<TournamentResult>(seasonId, 'tournaments'),
    readSeason<TournamentSchedule>(seasonId, 'schedules'),
  ]);

  const source = teams.find((t) => t.id === sourceId);
  const target = teams.find((t) => t.id === targetId);
  if (!source || !target) throw new UserError('Équipe introuvable.');

  const sourceSchool = source.schoolId ? schools.find((s) => s.id === source.schoolId) : undefined;
  const targetSchool = target.schoolId ? schools.find((s) => s.id === target.schoolId) : undefined;
  const sourceResolved = resolveTeam(source, sourceSchool);
  const targetResolved = resolveTeam(target, targetSchool);

  // Add source name & aliases to target
  const aliasSet = new Set([targetResolved.name, ...target.aliases]);
  for (const a of [sourceResolved.name, ...source.aliases]) {
    if (a && !aliasSet.has(a)) {
      target.aliases.push(a);
      aliasSet.add(a);
    }
  }

  // Update references in standings
  for (const st of standings) {
    for (const row of st.rows) {
      if (row.teamId === sourceId) row.teamId = targetId;
    }
  }

  // Update references in tournaments
  for (const tr of tournaments) {
    for (const sec of tr.sections) {
      for (const t of sec.teams) {
        if (t.teamId === sourceId) t.teamId = targetId;
      }
      for (const m of sec.matches) {
        if (m.teamAId === sourceId) m.teamAId = targetId;
        if (m.teamBId === sourceId) m.teamBId = targetId;
      }
      for (const f of sec.finals) {
        if (f.teamAId === sourceId) f.teamAId = targetId;
        if (f.teamBId === sourceId) f.teamBId = targetId;
      }
    }
  }

  // Update references in schedules
  for (const sc of schedules) {
    for (const v of sc.venues) {
      for (const sec of v.sections) {
        for (const t of sec.teams) {
          if (t.teamId === sourceId) t.teamId = targetId;
        }
      }
    }
  }

  const remainingTeams = teams.filter((t) => t.id !== sourceId);
  await Promise.all([
    writeSeason(seasonId, 'teams', remainingTeams),
    writeSeason(seasonId, 'standings', standings),
    writeSeason(seasonId, 'tournaments', tournaments),
    writeSeason(seasonId, 'schedules', schedules),
  ]);

  return { team: target, sourceName: sourceResolved.name, targetName: targetResolved.name };
}

