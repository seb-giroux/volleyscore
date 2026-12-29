import type {
  Division,
  ResolvedTeam,
  School,
  ScheduledTournament,
  TournamentResult,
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

export function formatSchoolAddress(school?: School): string {
  if (!school) return 'Adresse non renseignée';
  const parts = [school.address, school.city, school.postalCode].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Adresse non renseignée';
}

export function getInitials(name: string): string {
  const base = name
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

export function formatRatio(val: number): string {
  return val.toFixed(4).replace('.', ',');
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(29, 78, 216, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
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
