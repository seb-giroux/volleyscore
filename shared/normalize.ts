import type { ResolvedTeam, School, Team } from './types.js';

export function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function slugify(str: string): string {
  return stripAccents(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeKey(str: string): string {
  return stripAccents(str)
    .toLowerCase()
    .replace(/['’`]/g, ' ')
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDivisionTitle(raw: string): {
  id: string;
  name: string;
  level: string;
  gender: string;
  divisionLabel: string;
} {
  let cleaned = raw
    .replace(/^classement\s+/i, '')
    .replace(/^volleyball\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Normalize "Division 3" -> "D3", "Division 4" -> "D4"
  cleaned = cleaned
    .replace(/\bDivision\s*(\d+)\b/gi, 'D$1')
    .replace(/\bniveau\s*(\d+)\b/gi, 'Niveau $1')
    // RSEQ results sheets abbreviate the level: "Cadet Féminin D4 N1"
    .replace(/\b(D\d+)[\s-]*N(\d)\b/gi, '$1 Niveau $2')
    .replace(/\bf[ée]minin\b/gi, 'Féminin')
    .replace(/\bmasculin\b/gi, 'Masculin')
    .replace(/\batome\b/gi, 'Atome')
    .replace(/\bbenjamin\b/gi, 'Benjamin')
    .replace(/\bcadet\b/gi, 'Cadet')
    .replace(/\bjuv[ée]nile\b/gi, 'Juvénile');

  const levelMatch = cleaned.match(/\b(Atome|Benjamin|Cadet|Juvénile)\b/i);
  const genderMatch = cleaned.match(/\b(Féminin|Masculin|Mixte)\b/i);
  const divMatch = cleaned.match(/\b(D\d+(?:\s+Niveau\s+\d+)?)\b/i);

  const level = levelMatch
    ? levelMatch[1].charAt(0).toUpperCase() + levelMatch[1].slice(1).toLowerCase().replace('juvenile', 'Juvénile')
    : 'Autre';
  const normalizedLevel =
    stripAccents(level).toLowerCase() === 'juvenile' ? 'Juvénile' : level;
  const gender = genderMatch
    ? stripAccents(genderMatch[1]).toLowerCase() === 'feminin'
      ? 'Féminin'
      : stripAccents(genderMatch[1]).toLowerCase() === 'masculin'
        ? 'Masculin'
        : 'Mixte'
    : 'Mixte';
  const divisionLabel = divMatch
    ? divMatch[1].replace(/\bd(\d)/i, 'D$1').replace(/niveau/i, 'Niveau')
    : 'D3';

  const canonicalName =
    levelMatch && genderMatch && divMatch
      ? `${normalizedLevel} ${gender} ${divisionLabel}`
      : cleaned;

  return {
    id: slugify(canonicalName),
    name: canonicalName,
    level: normalizedLevel,
    gender,
    divisionLabel,
  };
}

const FRENCH_MONTHS: Record<string, string> = {
  janvier: '01',
  janv: '01',
  fevrier: '02',
  fevr: '02',
  mars: '03',
  avril: '04',
  avr: '04',
  mai: '05',
  juin: '06',
  juillet: '07',
  juil: '07',
  aout: '08',
  septembre: '09',
  sept: '09',
  octobre: '10',
  oct: '10',
  novembre: '11',
  nov: '11',
  decembre: '12',
  dec: '12',
};

export function parseFrenchDate(raw: string): string {
  const clean = stripAccents(raw).toLowerCase().trim();
  const isoMatch = clean.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return isoMatch[0];

  const match = clean.match(/(\d{1,2})\s*(?:er)?\s+([a-z]+)\.?\s+(\d{4})/);
  if (!match) return '';
  const day = match[1].padStart(2, '0');
  const month = FRENCH_MONTHS[match[2]];
  const year = match[3];
  if (!month) return '';
  return `${year}-${month}-${day}`;
}

export function parseFrenchNumber(raw: string): number {
  const cleaned = raw.replace(/\s+/g, '').replace(',', '.');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function schoolNames(s: School): string[] {
  return s.shortName ? [s.name, s.shortName, ...s.aliases] : [s.name, ...s.aliases];
}

export function matchSchool(rawName: string, schools: School[]): School | undefined {
  const target = normalizeKey(rawName);
  if (!target) return undefined;

  // 1. Exact alias/name match
  for (const s of schools) {
    const candidates = schoolNames(s).map(normalizeKey);
    if (candidates.includes(target)) return s;
  }

  // 2. Longest prefix/substring match (e.g. "P. Montignac Guillaume" -> Polyvalente Montignac)
  let best: { school: School; score: number } | undefined;
  for (const s of schools) {
    const candidates = schoolNames(s)
      .map(normalizeKey)
      .filter((c) => c.length >= 4);
    for (const c of candidates) {
      if (target === c) return s;
      if (target.startsWith(c + ' ') || target.includes(c)) {
        const score = c.length;
        if (!best || score > best.score) {
          best = { school: s, score };
        }
      }
    }
  }
  return best?.school;
}

/** Which name comes first when displaying a team: its team nickname or its school. */
export type NameOrder = 'team' | 'school';

export function normalizeTeamSuffix(value?: string): string | undefined {
  return value?.replace(/[()]/g, '').trim() || undefined;
}

export function resolveTeam(team: Team, school?: School, order: NameOrder = 'team'): ResolvedTeam {
  const suffix = normalizeTeamSuffix(team.suffix);
  const shortName = school?.shortName?.trim() || undefined;
  const individualName = school && suffix
    ? `${shortName || school.name} (${suffix})`
    : team.name?.trim() || undefined;
  const overridePrimaryColor = team.primaryColor?.trim() || undefined;
  const overrideSecondaryColor = team.secondaryColor?.trim() || undefined;
  const baseName = individualName || school?.name || team.id;
  const nickname = school?.nickname?.trim() || undefined;

  let displayName: string;
  let secondaryName: string | undefined;
  if (school && suffix && nickname && order === 'team') {
    // The school-based individual name stays in `name`, which matches RSEQ documents.
    displayName = `${nickname} (${suffix})`;
    secondaryName = school.name;
  } else if (individualName) {
    displayName = individualName;
    if (school && suffix && nickname !== (shortName || school.name)) secondaryName = nickname;
  } else if (order === 'school') {
    displayName = shortName || baseName;
    secondaryName = nickname || (shortName ? baseName : undefined);
  } else {
    displayName = nickname || baseName;
    secondaryName = nickname ? baseName : undefined;
  }

  return {
    ...team,
    suffix,
    name: baseName,
    nickname,
    displayName,
    secondaryName: secondaryName === displayName ? undefined : secondaryName,
    primaryColor: overridePrimaryColor || school?.primaryColor || '#1d4ed8',
    secondaryColor: overrideSecondaryColor || school?.secondaryColor || '#facc15',
    hasColorOverride: Boolean(overridePrimaryColor || overrideSecondaryColor),
    overridePrimaryColor,
    overrideSecondaryColor,
  };
}

const stripArticle = (s: string) => s.replace(/^(le|la|les)\s+/, '');
const schoolKey = (name: string) => stripArticle(normalizeKey(name));

/** Match the longest school prefix, but keep the original spelling of the suffix. */
export function extractTeamSuffix(rawName: string, school: School): string | undefined {
  const keys = schoolNames(school).map(schoolKey);
  const words = rawName.trim().split(/\s+/);
  for (let end = words.length; end > 0; end--) {
    if (keys.includes(schoolKey(words.slice(0, end).join(' ')))) {
      return normalizeTeamSuffix(words.slice(end).join(' '));
    }
  }
  return normalizeTeamSuffix(rawName);
}

/** Keep a standalone or legacy name available for matching the original RSEQ sheets. */
export function linkTeamToSchool(team: Team, school: School): Team {
  const { name, ...linked } = team;
  linked.schoolId = school.id;
  if (name) {
    linked.suffix ??= extractTeamSuffix(name, school);
    if (!linked.aliases.includes(name)) linked.aliases = [...linked.aliases, name];
  }
  return linked;
}

/**
 * Matches a team name within a division against existing teams, handling RSEQ variations like:
 * - "Salésien" vs "Le Salésien"
 * - "É.S. Tandem" vs "É.S. Tandem Delphine"
 * - "S. de Sherbrooke JC" vs "S. de Sherbrooke Jean Christophe"
 * - "Poly. La Samare" vs "Poly La Samare"
 */
export function matchTeamInDivision<T extends Team>(
  rawName: string,
  divisionId: string,
  teams: T[],
  schools: School[]
): T | undefined {
  const divTeams = teams.filter((t) => t.divisionId === divisionId);
  const schoolMap = new Map(schools.map((s) => [s.id, s]));
  const target = normalizeKey(rawName);
  if (!target) return undefined;

  const targetNoArt = stripArticle(target);

  const getTeamCandidates = (t: Team): string[] => {
    const sc = t.schoolId ? schoolMap.get(t.schoolId) : undefined;
    const base: string[] = [...t.aliases];
    if (sc && t.suffix) {
      base.unshift(resolveTeam(t, sc).name);
    } else if (t.name) {
      base.unshift(t.name);
    } else if (sc) {
      base.unshift(...schoolNames(sc));
    }
    return base;
  };

  // 1. Exact name or alias match
  for (const t of divTeams) {
    const candidates = getTeamCandidates(t).map(normalizeKey);
    if (candidates.includes(target)) return t;
  }

  // 2. Strip leading articles ("le ", "la ", "les ")
  for (const t of divTeams) {
    const candidates = getTeamCandidates(t).map((x) => stripArticle(normalizeKey(x)));
    if (candidates.includes(targetNoArt)) return t;
  }

  // 3. School-aware matching (only when one side has no extra suffix, or suffixes match by initials)
  const targetSchool = matchSchool(rawName, schools);
  if (targetSchool) {
    const sameSchoolTeams = divTeams.filter((t) => t.schoolId === targetSchool.id);
    const targetSuffix = normalizeKey(extractTeamSuffix(rawName, targetSchool) ?? '');
    const targetInitials = targetSuffix
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join('');

    // 3a. Exact suffix or initials match (e.g. "S. de Sherbrooke JC" <-> "S. de Sherbrooke Jean Christophe")
    for (const t of sameSchoolTeams) {
      const tSuffix = normalizeKey(t.suffix ?? '');
      const tInitials = tSuffix
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join('');
      if (
        (targetSuffix && tSuffix && targetSuffix === tSuffix) ||
        (targetSuffix.length >= 2 && targetSuffix === tInitials) ||
        (tSuffix.length >= 2 && tSuffix === targetInitials)
      ) {
        return t;
      }
    }

    // 3b. Only match when there is a single team from this school AND at least one side has no suffix
    // (e.g. "É.S. Tandem" <-> "É.S. Tandem Delphine", or "Le Salésien" <-> "Salésien")
    if (sameSchoolTeams.length === 1) {
      if (!targetSuffix || !sameSchoolTeams[0].suffix) {
        return sameSchoolTeams[0];
      }
    }
  }

  return undefined;
}
