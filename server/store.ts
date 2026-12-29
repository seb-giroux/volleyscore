import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AppConfig,
  AppDataBundle,
  Division,
  DivisionStandings,
  ImportRecord,
  ParsedPdfPayload,
  School,
  Team,
  TournamentResult,
} from '../shared/types.js';
import {
  isSchoolExactName,
  matchSchool,
  matchTeamInDivision,
  resolveTeam,
  slugify,
} from '../shared/normalize.js';
import { DEFAULT_SCHOOLS } from './defaultSchools.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');

const FILES = {
  config: path.join(DATA_DIR, 'config.json'),
  schools: path.join(DATA_DIR, 'schools.json'),
  divisions: path.join(DATA_DIR, 'divisions.json'),
  teams: path.join(DATA_DIR, 'teams.json'),
  standings: path.join(DATA_DIR, 'standings.json'),
  tournaments: path.join(DATA_DIR, 'tournaments.json'),
  imports: path.join(DATA_DIR, 'imports.json'),
};

const DEFAULT_CONFIG: AppConfig = {
  seasonName: 'Saison 2026-2027',
  regionName: "RSEQ Cantons-de-l'Est",
  adminPin: process.env.ADMIN_PIN || '1234',
};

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

async function ensureDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson<T>(filePath: string, data: T): Promise<void> {
  await ensureDir();
  const tmpPath = `${filePath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tmpPath, filePath);
}

export async function ensureInitialized(): Promise<void> {
  await ensureDir();
  try {
    await fs.access(FILES.config);
  } catch {
    await writeJson(FILES.config, DEFAULT_CONFIG);
  }
  try {
    await fs.access(FILES.schools);
  } catch {
    await writeJson(FILES.schools, DEFAULT_SCHOOLS);
  }
  for (const key of ['divisions', 'teams', 'standings', 'tournaments', 'imports'] as const) {
    try {
      await fs.access(FILES[key]);
    } catch {
      await writeJson(FILES[key], []);
    }
  }
}

export async function getConfig(): Promise<AppConfig> {
  await ensureInitialized();
  const cfg = await readJson<AppConfig>(FILES.config, DEFAULT_CONFIG);
  return {
    ...DEFAULT_CONFIG,
    ...cfg,
    adminPin: process.env.ADMIN_PIN || cfg.adminPin || '1234',
  };
}

export async function saveConfig(partial: Partial<AppConfig>): Promise<AppConfig> {
  const current = await getConfig();
  const updated = { ...current, ...partial };
  await writeJson(FILES.config, updated);
  return updated;
}

export async function getSchools(): Promise<School[]> {
  await ensureInitialized();
  return readJson<School[]>(FILES.schools, DEFAULT_SCHOOLS);
}

export async function saveSchools(schools: School[]): Promise<void> {
  await writeJson(FILES.schools, schools);
}

export async function getDivisions(): Promise<Division[]> {
  await ensureInitialized();
  return readJson<Division[]>(FILES.divisions, []);
}

export async function saveDivisions(divisions: Division[]): Promise<void> {
  await writeJson(FILES.divisions, divisions);
}

export async function getTeams(): Promise<Team[]> {
  await ensureInitialized();
  return readJson<Team[]>(FILES.teams, []);
}

export async function saveTeams(teams: Team[]): Promise<void> {
  await writeJson(FILES.teams, teams);
}

export async function getStandings(): Promise<DivisionStandings[]> {
  await ensureInitialized();
  return readJson<DivisionStandings[]>(FILES.standings, []);
}

export async function saveStandings(standings: DivisionStandings[]): Promise<void> {
  await writeJson(FILES.standings, standings);
}

export async function getTournaments(): Promise<TournamentResult[]> {
  await ensureInitialized();
  return readJson<TournamentResult[]>(FILES.tournaments, []);
}

export async function saveTournaments(tournaments: TournamentResult[]): Promise<void> {
  await writeJson(FILES.tournaments, tournaments);
}

export async function getImports(): Promise<ImportRecord[]> {
  await ensureInitialized();
  return readJson<ImportRecord[]>(FILES.imports, []);
}

export async function saveImports(imports: ImportRecord[]): Promise<void> {
  await writeJson(FILES.imports, imports);
}

export async function getAllData(): Promise<AppDataBundle> {
  const [config, schools, divisions, teams, standings, tournaments, imports] = await Promise.all([
    getConfig(),
    getSchools(),
    getDivisions(),
    getTeams(),
    getStandings(),
    getTournaments(),
    getImports(),
  ]);
  const { adminPin: _pin, ...publicConfig } = config;
  return {
    config: publicConfig,
    schools,
    divisions,
    teams,
    standings,
    tournaments,
    imports,
  };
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
    // Only set a name override if the team name differs from the school's canonical names/aliases
    const needsNameOverride = !isSchoolExactName(cleanName, school);
    const team: Team = {
      id: `${divisionId}__${slugify(cleanName)}`,
      divisionId,
      schoolId: school.id,
      aliases: [],
    };
    if (needsNameOverride) {
      team.name = cleanName;
    }
    return team;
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
    const effectiveName = resolveTeam(existing, school).name;
    if (
      effectiveName.toLowerCase() !== cleanName.toLowerCase() &&
      !(school && isSchoolExactName(cleanName, school) && !existing.name) &&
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

export async function commitParsedPayload(payload: ParsedPdfPayload): Promise<{
  summary: string;
  importRecord: ImportRecord;
}> {
  const [schools, divisions, teams, standings, tournaments, imports] = await Promise.all([
    getSchools(),
    getDivisions(),
    getTeams(),
    getStandings(),
    getTournaments(),
    getImports(),
  ]);

  let summary = '';
  let divisionIdForLog: string | undefined;

  if (payload.type === 'calendar') {
    let updatedDivs = 0;
    let totalTeamsAdded = 0;
    for (const item of payload.divisions) {
      const div = { ...item.division };
      // Resolve hostSchoolId for every venue in schedule
      div.schedule = div.schedule.map((ev) => ({
        ...ev,
        venues: ev.venues.map((v) => {
          const matched = matchSchool(v.hostName, schools);
          return {
            ...v,
            hostSchoolId: v.hostSchoolId || matched?.id,
          };
        }),
      }));

      // Ensure all teams exist
      const beforeCount = teams.length;
      for (const tName of item.teamNames) {
        ensureTeamInList(div.id, tName, teams, schools);
      }
      totalTeamsAdded += teams.length - beforeCount;

      const idx = divisions.findIndex((d) => d.id === div.id);
      if (idx >= 0) {
        divisions[idx] = div;
      } else {
        divisions.push(div);
      }
      updatedDivs++;
    }

    await Promise.all([saveDivisions(divisions), saveTeams(teams)]);
    summary = `${updatedDivs} catégories et ${totalTeamsAdded} nouvelles équipes importées depuis le calendrier maître.`;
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

    const idx = standings.findIndex((s) => s.divisionId === st.divisionId);
    if (idx >= 0) {
      standings[idx] = st;
    } else {
      standings.push(st);
    }

    await Promise.all([saveDivisions(divisions), saveTeams(teams), saveStandings(standings)]);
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
      const resolvedFinals = sec.finals.map((f) => {
        const tA = ensureTeamInList(tr.divisionId, f.teamAName, teams, schools);
        const tB = ensureTeamInList(tr.divisionId, f.teamBName, teams, schools);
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

    await Promise.all([saveDivisions(divisions), saveTeams(teams), saveTournaments(tournaments)]);
    summary = `Résultats ${tr.divisionName} du ${tr.dateLabel} (${tr.sections.length} sections) sauvegardés.`;
  }

  const importRecord: ImportRecord = {
    id: `imp-${Date.now()}`,
    type: payload.type,
    fileName: payload.fileName,
    divisionId: divisionIdForLog,
    summary,
    importedAt: new Date().toISOString(),
  };
  imports.unshift(importRecord);
  await saveImports(imports.slice(0, 50));

  return { summary, importRecord };
}

export async function mergeTeams(sourceId: string, targetId: string): Promise<Team> {
  if (sourceId === targetId) throw new Error('Les deux équipes doivent être différentes.');
  const [schools, teams, standings, tournaments] = await Promise.all([
    getSchools(),
    getTeams(),
    getStandings(),
    getTournaments(),
  ]);

  const source = teams.find((t) => t.id === sourceId);
  const target = teams.find((t) => t.id === targetId);
  if (!source || !target) throw new Error('Équipe introuvable.');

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

  const remainingTeams = teams.filter((t) => t.id !== sourceId);
  await Promise.all([
    saveTeams(remainingTeams),
    saveStandings(standings),
    saveTournaments(tournaments),
  ]);

  return target;
}

