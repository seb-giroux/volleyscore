import type { CSSProperties } from 'react';
import type {
  Division,
  ResolvedTeam,
  School,
  ScheduledTournament,
  TournamentResult,
  TournamentSectionResult,
} from '../shared/types.js';

export function buildGoogleMapsUrl(school?: School, fallbackName?: string): string {
  if (school && (school.address || school.city)) {
    const query = [school.name, school.address, school.city, 'Québec', school.postalCode]
      .filter(Boolean)
      .join(', ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }
  const query = `${fallbackName || 'École secondaire'}, Québec`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export interface TournamentVenue {
  name: string;
  school?: School;
  /** Sections played at this venue. */
  sections: string[];
}

/** The host schools of a tournament (its sections can be played in different schools), in section order. */
export function tournamentVenues(t: TournamentResult, schoolMap: Map<string, School>): TournamentVenue[] {
  const venues: TournamentVenue[] = [];
  const add = (name: string, schoolId: string | undefined, sectionName?: string) => {
    const school = schoolId ? schoolMap.get(schoolId) : undefined;
    let venue = venues.find((v) => (school ? v.school?.id === school.id : !v.school && v.name === name));
    if (!venue) {
      venue = { name, school, sections: [] };
      venues.push(venue);
    }
    if (sectionName) venue.sections.push(sectionName);
  };
  for (const sec of t.sections) {
    if (sec.venueName) add(sec.venueName, sec.venueSchoolId, sec.sectionName);
    else add(t.venueName, t.venueSchoolId, sec.sectionName);
  }
  if (venues.length === 0) add(t.venueName, t.venueSchoolId);
  return venues;
}

/** City of a venue (school name when the city is unknown). */
export const venueCity = (v: TournamentVenue) => v.school?.city || v.name;

/** Labels of the venues: their city, plus the school when two venues share a city. */
export function venueLabels(venues: TournamentVenue[]): string[] {
  const cities = venues.map(venueCity);
  return cities.map((city, i) =>
    cities.indexOf(city) !== cities.lastIndexOf(city) ? `${city} (${venues[i].name})` : city
  );
}

export function getInitials(name: string): string {
  const base = name
    .replace(/[()]/g, ' ')
    .trim()
    .replace(/^(É\.S\.|É\.I\.|É\. sec\.|C\.|P\.|Poly\.?|S\.|École|Collège|Polyvalente|Séminaire)\s+/i, '')
    .replace(/^(de la|du|de)\s+/i, '');
  const cleaned = base.replace(/^(?:(?:le|la|les)\s+|l['’]\s*)/i, '');
  const words = cleaned.split(/[\s-]+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  if (cleaned !== base && words.length === 1) return words[0][0].toUpperCase();
  return (cleaned.slice(0, 2) || 'VB').toUpperCase();
}

export function getQualificationCutoff(regionalFinalsRule?: string): number {
  if (!regionalFinalsRule) return 8;
  const m = regionalFinalsRule.match(/(\d+)/);
  return m ? Number(m[1]) : 8;
}

/** The last tournament that counts in the standings (the regional final, CRS, does not). */
export function lastRankedTournament(schedule: ScheduledTournament[]): ScheduledTournament | undefined {
  let last: ScheduledTournament | undefined;
  for (const t of schedule) {
    if (!t.isCRS && t.tournamentNumber && t.tournamentNumber > (last?.tournamentNumber ?? 0)) last = t;
  }
  return last;
}

export function getTodayIso(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function daysUntil(isoDate: string): number | null {
  if (!isoDate) return null;
  const target = new Date(`${isoDate}T12:00:00`);
  const today = new Date(`${getTodayIso()}T12:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function findNextTournament(schedule: ScheduledTournament[]): ScheduledTournament | undefined {
  const today = getTodayIso();
  return [...schedule]
    .filter((ev) => ev.date && ev.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

export function findTeamByIdOrName(
  teams: ResolvedTeam[],
  divisionId: string,
  teamId?: string,
  teamName?: string
): ResolvedTeam | undefined {
  if (teamId) {
    const byId = teams.find((t) => t.id === teamId);
    if (byId) return byId;
  }
  if (teamName) {
    const low = teamName.trim().toLowerCase();
    return teams.find(
      (t) =>
        t.divisionId === divisionId &&
        (t.name.toLowerCase() === low || t.aliases.some((a) => a.toLowerCase() === low))
    );
  }
  return undefined;
}

/** RSEQ grids keep the original labels except for teams distinguished by a suffix. */
export function teamSheetLabel(
  teams: ResolvedTeam[],
  divisionId: string,
  rawName: string,
  teamId?: string
): string {
  const team = findTeamByIdOrName(teams, divisionId, teamId, rawName);
  return team?.suffix ? team.displayName : rawName;
}

/** In compact match labels, only repeat the school when a nickname is ambiguous. */
export function schoolForSharedNickname(team: ResolvedTeam, teams: ResolvedTeam[]): string | undefined {
  if (team.displayName !== team.nickname || !team.secondaryName) return undefined;
  const shared = teams.some(
    (other) =>
      other.divisionId === team.divisionId &&
      other.id !== team.id &&
      other.displayName === team.displayName
  );
  return shared ? team.secondaryName : undefined;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(29, 78, 216, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

type Rgb = [number, number, number];

// Backgrounds team-colored text is drawn on: light slate-50 (darkest light-theme background) and
// the dark-theme --color-surface (lightest dark-theme background), see index.css.
const LIGHT_BACKGROUND = '#f8fafc';
const DARK_BACKGROUND = '#101828';
const WHITE = '#ffffff';
const INK = '#0f172a';
const MIN_TEXT_CONTRAST = 4.5; // WCAG AA, normal text
// Dark-theme muted text (slate-400) already sits near 7:1, so accent text needs more to stand out.
const DARK_ACCENT_CONTRAST = 7;

function parseHex(hex: string): Rgb | null {
  const clean = hex.trim().replace('#', '');
  const full = clean.length === 3 ? [...clean].map((c) => c + c).join('') : clean;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
}

function rgbToHex(rgb: Rgb): string {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The color, lightened (dark background) or darkened (light background) just enough to be
 * readable as text on `background`, so team colors keep their hue without disappearing.
 */
export function readableOn(color: string, background: string, minContrast = MIN_TEXT_CONTRAST): string {
  const rgb = parseHex(color);
  const bg = parseHex(background);
  if (!rgb || !bg) return color;
  const target: Rgb = luminance(bg) > 0.18 ? [0, 0, 0] : [255, 255, 255];
  for (let step = 0; step <= 20; step++) {
    const t = step / 20;
    const mixed = rgb.map((c, i) => c + (target[i] - c) * t) as Rgb;
    if (contrast(mixed, bg) >= minContrast) return rgbToHex(mixed);
  }
  return rgbToHex(target);
}

/**
 * CSS variables for a team color used as text, for both themes. Pair with the classes
 * `text-(--accent-light) dark:text-(--accent-dark)`.
 */
export function accentTextVars(color: string): CSSProperties {
  return {
    '--accent-light': readableOn(color, LIGHT_BACKGROUND),
    '--accent-dark': readableOn(color, DARK_BACKGROUND, DARK_ACCENT_CONTRAST),
  } as CSSProperties;
}

/** White, or dark text when white isn't readable, for text drawn on a team-colored background. */
export function textColorOn(background: string): string {
  const bg = parseHex(background);
  if (!bg) return WHITE;
  const candidates = [WHITE, INK, '#000000'].map((c) => ({ c, ratio: contrast(parseHex(c)!, bg) }));
  return (
    candidates.find((x) => x.ratio >= MIN_TEXT_CONTRAST) ??
    candidates.reduce((a, b) => (b.ratio > a.ratio ? b : a))
  ).c;
}

export interface TeamSectionInfo {
  currentSection: string;
  projectedSection?: string;
  movement: 'up' | 'down' | 'stay';
  source: 'tournament' | 'initial';
}

function getProgressionCount(seasonSeeding?: string): number {
  if (!seasonSeeding) return 0;
  const low = seasonSeeding.toLowerCase();
  if (/n\/a|aucun/i.test(low)) return 0;
  if (/\bdeux\s+[ée]quipes?\b|\b2\s+[ée]quipes?\b/.test(low)) return 2;
  if (/\bune\s+[ée]quipe\b|\b1\s+[ée]quipe\b/.test(low)) return 1;
  if (/progression/.test(low)) return 1;
  return 0;
}

/** The two places a section final decides, from its label: "Finale 3e–4e place" → [3, 4]. */
function finalPlaces(label: string): [number, number] | undefined {
  const ranks = /(\d+)\D+(\d+)/.exec(label);
  return ranks ? [Number(ranks[1]), Number(ranks[2])] : undefined;
}

/**
 * Where a team finished in its section: the place won or lost in its final, otherwise its
 * preliminary rank. Unknown while its final has no winner, when the results sheet ranks no team
 * (rank 0), or when a final decides that rank without the team.
 */
export function sectionPlace(
  section: Pick<TournamentSectionResult, 'finals'>,
  prelimRank: number,
  isTeam: (id: string | undefined, name: string) => boolean
): number | undefined {
  const final = section.finals.find((f) => isTeam(f.teamAId, f.teamAName) || isTeam(f.teamBId, f.teamBName));
  if (!final) {
    const decidedByFinal = section.finals.some((f) => finalPlaces(f.label)?.includes(prelimRank));
    return prelimRank < 1 || decidedByFinal ? undefined : prelimRank;
  }
  const places = finalPlaces(final.label);
  if (!places || !final.winnerSide) return undefined;
  const side = isTeam(final.teamAId, final.teamAName) ? 'A' : 'B';
  return final.winnerSide === side ? places[0] : places[1];
}

/** Find the first result for this team in the supplied order (newest first for a preview). */
export function findTeamResult(
  tournaments: TournamentResult[],
  isTeam: (id: string | undefined, name: string) => boolean
) {
  for (const tournament of tournaments) {
    for (const section of tournament.sections) {
      const row = section.teams.find((t) => isTeam(t.teamId, t.teamName));
      if (row) return { tournament, section, row, place: sectionPlace(section, row.rank, isTeam) };
    }
  }
}

/**
 * Computes each team's current section (from latest tournament or initial seeding)
 * and projected next-tournament section (applying RSEQ progression-régression rules
 * using section final results when present).
 */
export function computeTeamSections(
  division: Division,
  teams: ResolvedTeam[],
  tournaments: TournamentResult[]
): Map<string, TeamSectionInfo> {
  const result = new Map<string, TeamSectionInfo>();
  const latestTournament = [...tournaments].sort((a, b) => b.date.localeCompare(a.date))[0];

  if (latestTournament && latestTournament.sections.length > 0) {
    const sortedSections = [...latestTournament.sections].sort((a, b) =>
      a.sectionName.localeCompare(b.sectionName, 'fr')
    );
    const moveCount =
      sortedSections.length > 1 ? getProgressionCount(division.format.seasonSeeding) : 0;

    sortedSections.forEach((sec, sIdx) => {
      // Order teams by preliminary rank first
      const ordered = [...sec.teams]
        .sort((a, b) => a.rank - b.rank)
        .map((st) => {
          const teamObj = findTeamByIdOrName(teams, division.id, st.teamId, st.teamName);
          return {
            key: teamObj?.id || st.teamId || st.teamName.toLowerCase(),
            rawName: st.teamName,
            prelimRank: st.rank,
          };
        });

      // Apply section finals (1re-2e and 3e-4e) to determine exact final placement in section
      for (const f of sec.finals) {
        if (!f.winnerSide) continue;
        const winnerObj = findTeamByIdOrName(
          teams,
          division.id,
          f.winnerSide === 'A' ? f.teamAId : f.teamBId,
          f.winnerSide === 'A' ? f.teamAName : f.teamBName
        );
        const loserObj = findTeamByIdOrName(
          teams,
          division.id,
          f.winnerSide === 'A' ? f.teamBId : f.teamAId,
          f.winnerSide === 'A' ? f.teamBName : f.teamAName
        );
        const winnerKey =
          winnerObj?.id ||
          (f.winnerSide === 'A' ? f.teamAId || f.teamAName : f.teamBId || f.teamBName).toLowerCase();
        const loserKey =
          loserObj?.id ||
          (f.winnerSide === 'A' ? f.teamBId || f.teamBName : f.teamAId || f.teamAName).toLowerCase();

        const wIdx = ordered.findIndex((o) => o.key === winnerKey);
        const lIdx = ordered.findIndex((o) => o.key === loserKey);
        if (wIdx >= 0 && lIdx >= 0 && wIdx > lIdx) {
          // Winner beat higher-seeded opponent: swap their final placements
          const tmp = ordered[lIdx];
          ordered[lIdx] = ordered[wIdx];
          ordered[wIdx] = tmp;
        }
      }

      const n = ordered.length;
      ordered.forEach((entry, idx) => {
        const finalPos = idx + 1;
        let projectedSection = sec.sectionName;
        let movement: 'up' | 'down' | 'stay' = 'stay';

        if (moveCount > 0) {
          if (finalPos <= moveCount && sIdx > 0) {
            projectedSection = sortedSections[sIdx - 1].sectionName;
            movement = 'up';
          } else if (finalPos > n - moveCount && sIdx < sortedSections.length - 1) {
            projectedSection = sortedSections[sIdx + 1].sectionName;
            movement = 'down';
          }
        }

        result.set(entry.key, {
          currentSection: sec.sectionName,
          projectedSection,
          movement,
          source: 'tournament',
        });
      });
    });

    return result;
  }

  // Fallback to 1st-tournament initial sections from calendar.pdf
  const letters = Object.keys(division.initialSections).sort();
  for (const letter of letters) {
    for (const rawName of division.initialSections[letter]) {
      const teamObj = findTeamByIdOrName(teams, division.id, undefined, rawName);
      const key = teamObj?.id || rawName.toLowerCase();
      if (!result.has(key)) {
        result.set(key, {
          currentSection: letter,
          projectedSection: letter,
          movement: 'stay',
          source: 'initial',
        });
      }
    }
  }

  return result;
}

/**
 * The sections a host school receives, from its calendar label ("Section A, B et C" → A, B, C).
 * None for the "Section x" placeholders, before the RSEQ assigns the sections.
 */
export function venueSectionLetters(sectionsLabel: string): string[] {
  const list = /^sections?\s+(.*)$/i.exec(sectionsLabel.trim())?.[1] ?? '';
  return list.match(/\b[A-Z]\b/g) ?? [];
}
