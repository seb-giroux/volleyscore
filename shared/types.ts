export interface School {
  id: string;
  name: string;
  /** Name people commonly use for the school (e.g. "Le Triolet", "Mont Notre-Dame"). */
  shortName?: string;
  /** Sports team name (e.g. "Les Harfangs"). */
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
  /** Master calendar the division comes from (file name; RSEQ URL and publication date for website imports). */
  sourceFile?: string;
  sourceUrl?: string;
  sourceUploadedAt?: string;
}

export interface Team {
  id: string;
  divisionId: string;
  schoolId?: string;
  /** Standalone name when the team has no linked school. */
  name?: string;
  /** Distinguishes teams of the same school, e.g. "3A" or "Anne-Sophie", without parentheses. */
  suffix?: string;
  /** Optional override: when omitted, inherits `primaryColor` from the linked School. */
  primaryColor?: string;
  /** Optional override: when omitted, inherits `secondaryColor` from the linked School. */
  secondaryColor?: string;
  aliases: string[];
}

export interface ResolvedTeam extends Team {
  /** School and suffix, standalone team name, or full school name. */
  name: string;
  /** School team name / mascot (e.g. "Les Harfangs", "Les Patriotes"). */
  nickname?: string;
  /** The preferred school or team name, including the team's suffix when present. */
  displayName: string;
  /** Secondary line shown under displayName (school name or team nickname, depending on order). */
  secondaryName?: string;
  primaryColor: string;
  secondaryColor: string;
  hasColorOverride: boolean;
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
  /** Host school of the section: the sections of one tournament can be played in different schools. */
  venueName?: string;
  venueSchoolId?: string;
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
  /** Where the PDF was downloaded from (RSEQ website import) and when RSEQ published it. */
  sourceUrl?: string;
  sourceUploadedAt?: string;
}

/** A team of a tournament schedule, with its seed in its section ("A1", "A2"…). */
export interface ScheduleTeam {
  seed: string;
  teamName: string;
  teamId?: string;
}

export interface ScheduleSection {
  name: string; // "A", "B"…
  teams: ScheduleTeam[];
}

export interface ScheduledGame {
  /** Game number ("# match"). */
  number?: number;
  /** Start time, "HH:MM" (24 h). */
  time: string;
  /** Court as printed ("Terrain 1"). */
  court?: string;
  section: string;
  /** Seed of each team ("A2"), or a rank in the section ("1er B") for a placement game. */
  sideA: string;
  sideB: string;
  /** Game between the section ranks after the round robin (1er vs 2e, 3e vs 4e). */
  placement?: boolean;
  /** Best of three sets (the other games are played in 2 sets). */
  bestOfThree?: boolean;
}

/** One host school of a tournament schedule, with its sections and games. */
export interface ScheduleVenue {
  venueName: string;
  venueSchoolId?: string;
  sections: ScheduleSection[];
  games: ScheduledGame[];
  notes: string[];
}

/** Game schedule of a tournament, published by RSEQ before it is played ("Horaire" PDF). */
export interface TournamentSchedule {
  /** Same id as the results of the tournament: "{divisionId}__{date}". */
  id: string;
  divisionId: string;
  divisionName: string;
  date: string; // YYYY-MM-DD
  dateLabel: string;
  tournamentNumber?: number;
  venues: ScheduleVenue[];
  importedAt: string;
  sourceFile?: string;
  /** Where the PDF was downloaded from (RSEQ website import) and when RSEQ published it. */
  sourceUrl?: string;
  sourceUploadedAt?: string;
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
  /** Where the PDF was downloaded from (RSEQ website import) and when RSEQ published it. */
  sourceUrl?: string;
  sourceUploadedAt?: string;
  rows: StandingRow[];
}

export interface ImportRecord {
  id: string;
  type: 'calendar' | 'standings' | 'results' | 'schedule';
  fileName: string;
  divisionId?: string;
  summary: string;
  importedAt: string;
  sourceUrl?: string;
}

/**
 * State of a PDF published on the RSEQ website, compared with the stored data.
 * - new: nothing stored yet for this tournament (results), this division and tournament (standings)
 *   or this season (calendar)
 * - update: stored from another (older or manually uploaded) file, or the file was replaced since
 * - imported: this file is the one already imported
 * - superseded: a newer file exists for the same tournament (correction)
 * - played: schedule of a tournament that is over (its results replace it), not worth importing
 * - unmatched: the file name could not be tied to a division or a scheduled tournament, or the
 *   calendar is for another season
 */
export type RemoteFileStatus = 'new' | 'update' | 'imported' | 'superseded' | 'played' | 'unmatched';

/**
 * results: Resultats-{CODE}-{jour}-{mois}.pdf; standings: {CODE}-Classement-apres-{N}e-tournoi.pdf;
 * calendar: Master-Calendrier-Saison-{AA}-{AA}.pdf (schedule, host schools and sections of every division);
 * schedule: Horaire-{CODE}-{jour}-{mois}.pdf (games of an upcoming tournament)
 */
export type RemoteFileKind = 'results' | 'standings' | 'calendar' | 'schedule';

export interface RemoteFile {
  kind: RemoteFileKind;
  url: string;
  fileName: string;
  /** RSEQ publication date; for a calendar replaced without changing its address, when it was replaced. */
  uploadedAt: string;
  /** Division code in the file name (results, standings and schedules). */
  divisionCode?: string;
  divisionId?: string;
  divisionName?: string;
  /** Season written in a calendar's file name ("2026-2027"). */
  season?: string;
  /** Date of the tournament (for standings: the tournament after which the standings were computed). */
  date?: string;
  tournamentNumber?: number;
  /**
   * Stored item the file maps to: tournament id (results and schedules), "{divisionId}#{N}"
   * (standings) or "calendar".
   */
  targetId?: string;
  status: RemoteFileStatus;
  /** Source of the data currently stored for the same target. */
  currentSource?: string;
}

export interface RemoteMissingTournament {
  divisionId: string;
  divisionName: string;
  date: string;
  tournamentNumber?: number;
}

export interface RemoteScan {
  checkedAt: string;
  /**
   * media-api: full list from the WordPress media library; url-probe: URLs guessed from the calendar
   * and the links of the volleyball page.
   */
  method: 'media-api' | 'url-probe';
  warnings: string[];
  /** Master calendar, results, standings and schedule files, newest upload first. */
  files: RemoteFile[];
  /** Past tournaments of the calendar for which no results file was found. */
  missing: RemoteMissingTournament[];
  /** Divisions whose standings after their last played tournament are not published yet. */
  missingStandings: RemoteMissingTournament[];
  /** Tournaments of the next days whose schedule is not published yet. */
  missingSchedules: RemoteMissingTournament[];
}

export interface RemoteImportOutcome {
  url: string;
  fileName: string;
  ok: boolean;
  summary?: string;
  error?: string;
  warnings: string[];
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
    }
  | {
      type: 'schedule';
      fileName: string;
      warnings: string[];
      schedule: TournamentSchedule;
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
  /** Game schedules of the tournaments that have no results yet. */
  schedules: TournamentSchedule[];
  imports: ImportRecord[];
  /** Most recent results/standings/schedule/calendar import of the active season (ISO date). */
  dataUpdatedAt?: string;
  /** Most recent master calendar import of the active season (ISO date). */
  calendarUpdatedAt?: string;
  /** Set only in the public static site's data.json: when it was generated (ISO date). */
  publishedAt?: string;
}
