export interface School {
  id: string;
  name: string;
  nickname?: string;
  address: string;
  city: string;
  postalCode?: string;
  primaryColor: string;
  secondaryColor: string;
  aliases: string[];
}

export interface DivisionFormat {
  teamCountLabel?: string;
  rankingFormula?: string;
  regionalFinals?: string;
  firstTournamentRule?: string;
  firstTournamentSeeding?: string;
  secondTournamentSeeding?: string;
  seasonSeeding?: string;
}

export interface ScheduledVenue {
  sectionsLabel: string;
  hostSchoolId?: string;
  hostName: string;
}

export interface ScheduledTournament {
  id: string;
  date: string; // YYYY-MM-DD or '' if unparseable
  dateLabel: string;
  isCRS: boolean;
  tournamentNumber?: number;
  notes?: string;
  venues: ScheduledVenue[];
}

export interface Division {
  id: string;
  name: string;
  level: string; // Atome | Benjamin | Cadet | Juvénile
  gender: string; // Féminin | Masculin | Mixte
  divisionLabel: string; // D3 | D4 | D4 Niveau 1
  teamCount: number;
  format: DivisionFormat;
  initialSections: Record<string, string[]>;
  schedule: ScheduledTournament[];
}

export interface Team {
  id: string;
  divisionId: string;
  schoolId?: string;
  /** Optional override: when omitted, inherits `nickname` (or `name`) from the linked School. */
  name?: string;
  /** Optional override: when omitted, inherits `primaryColor` from the linked School. */
  primaryColor?: string;
  /** Optional override: when omitted, inherits `secondaryColor` from the linked School. */
  secondaryColor?: string;
  aliases: string[];
}

export interface ResolvedTeam extends Team {
  /** Override name if set, otherwise school name. */
  name: string;
  /** School team name / mascot (e.g. "Les Harfangs", "Les Patriotes"). */
  nickname?: string;
  /** Primary display name: override name if set, else school nickname, else school name. */
  displayName: string;
  primaryColor: string;
  secondaryColor: string;
  hasNameOverride: boolean;
  hasColorOverride: boolean;
  overrideName?: string;
  overridePrimaryColor?: string;
  overrideSecondaryColor?: string;
}

export interface SetScore {
  a: number;
  b: number;
}

export interface SectionTeamStanding {
  slot: number;
  teamId?: string;
  teamName: string;
  setsWon: number;
  setsLost: number;
  pointsFor: number;
  pointsAgainst: number;
  pointsRatio: number;
  ethics: number;
  rank: number;
}

export interface MatchResult {
  id: string;
  teamASlot: number;
  teamBSlot: number;
  teamAId?: string;
  teamAName: string;
  teamBId?: string;
  teamBName: string;
  sets: SetScore[];
}

export interface FinalMatchResult {
  id: string;
  label: string; // "Finale 1re-2e" | "Finale 3e-4e"
  teamASeedLabel: string; // "1er" | "3e"
  teamBSeedLabel: string; // "2e" | "4e"
  teamAId?: string;
  teamAName: string;
  teamBId?: string;
  teamBName: string;
  sets: SetScore[];
  winnerSide?: 'A' | 'B';
}

export interface TournamentSectionResult {
  sectionName: string; // "A", "B", "C"...
  teams: SectionTeamStanding[];
  matches: MatchResult[];
  finals: FinalMatchResult[];
}

export interface TournamentResult {
  id: string;
  divisionId: string;
  divisionName: string;
  date: string; // YYYY-MM-DD
  dateLabel: string;
  venueSchoolId?: string;
  venueName: string;
  tournamentNumber?: number;
  sections: TournamentSectionResult[];
  importedAt: string;
  sourceFile?: string;
}

export interface StandingRow {
  rank: number;
  teamId?: string;
  teamName: string;
  lastTournament?: {
    setsWon: number;
    setsLost: number;
    pointsFor: number;
    pointsAgainst: number;
    ethics: number;
    rankingPoints: number;
  };
  gamesPlayed: number;
  setsWon: number;
  setsLost: number;
  setsRatio: number;
  pointsFor: number;
  pointsAgainst: number;
  pointsRatio: number;
  ethics: number;
  rankingPoints: number;
  totalPoints: number;
}

export interface DivisionStandings {
  divisionId: string;
  divisionName: string;
  tournamentNumber: number;
  label: string;
  updatedAt: string;
  sourceFile?: string;
  rows: StandingRow[];
}

export interface ImportRecord {
  id: string;
  type: 'calendar' | 'standings' | 'results';
  fileName: string;
  divisionId?: string;
  summary: string;
  importedAt: string;
}

export interface AppConfig {
  regionName: string;
  adminPin: string;
}

export interface SeasonInfo {
  id: string;
  name: string;
  createdAt: string;
}

export interface SeasonSummary extends SeasonInfo {
  active: boolean;
  divisions: number;
  teams: number;
  tournaments: number;
  standings: number;
}

export type SnapshotKind =
  | 'initial'
  | 'external'
  | 'import'
  | 'edit'
  | 'season'
  | 'restore'
  | 'manual'
  | 'system';

export interface SnapshotStats {
  seasonId?: string;
  seasonName?: string;
  seasons: number;
  schools: number;
  divisions: number;
  teams: number;
  tournaments: number;
  standings: number;
}

/** One saved version of all data files (see server/history.ts). */
export interface SnapshotInfo {
  id: string;
  seq: number;
  createdAt: string;
  label: string;
  detail?: string;
  kind: SnapshotKind;
  /** Data files (relative to data/) added, modified or removed compared to the previous version. */
  changedFiles: string[];
  stats?: SnapshotStats;
  restoredFrom?: string;
}

export interface ParsedCalendarDivision {
  division: Division;
  teamNames: string[];
}

export type ParsedPdfPayload =
  | {
      type: 'calendar';
      fileName: string;
      warnings: string[];
      divisions: ParsedCalendarDivision[];
    }
  | {
      type: 'standings';
      fileName: string;
      warnings: string[];
      standings: DivisionStandings;
    }
  | {
      type: 'results';
      fileName: string;
      warnings: string[];
      tournament: TournamentResult;
    };

export interface PublicConfig {
  regionName: string;
  seasonId: string;
  seasonName: string;
}

export interface AppDataBundle {
  config: PublicConfig;
  seasons: SeasonInfo[];
  schools: School[];
  divisions: Division[];
  teams: Team[];
  standings: DivisionStandings[];
  tournaments: TournamentResult[];
  imports: ImportRecord[];
  /** Set only in the public static site's data.json: when it was generated (ISO date). */
  publishedAt?: string;
}
