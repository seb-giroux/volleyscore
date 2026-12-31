import { useI18n } from '../i18n.js';
import type { ReactNode } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  MapPin,
  Medal,
  Shield,
  TrendingUp,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type {
  Division,
  DivisionStandings,
  ResolvedTeam,
  School,
  TournamentResult,
  TournamentSchedule,
} from '../../shared/types.js';
import {
  computeTeamSections,
  daysUntil,
  findNextTournament,
  findTeamByIdOrName,
  getQualificationCutoff,
  hexToRgba,
  lastRankedTournament,
  sectionPlace,
  textColorOn,
  tournamentVenues,
  venueSectionLetters,
} from '../utils.js';
import { GameList, GameTitle, GameRow, Opponent } from './GameList.js';
import { TeamBadge } from './TeamBadge.js';
import { TeamLink } from './TeamLink.js';
import { confirmSection, findScheduleSpot, MapsLink, MyScheduleGames } from './TournamentScheduleView.js';

interface DashboardViewProps {
  division: Division;
  team: ResolvedTeam;
  teams: ResolvedTeam[];
  school?: School;
  schools: School[];
  standings?: DivisionStandings;
  tournaments: TournamentResult[];
  /** Published game schedules of the division's tournaments that have no results yet. */
  schedules: TournamentSchedule[];
  onNavigate: (tab: 'standings' | 'tournaments', tournamentDate?: string) => void;
}

export function DashboardView({
  division,
  team,
  teams,
  school,
  schools,
  standings,
  tournaments,
  schedules,
  onNavigate,
}: DashboardViewProps) {
  const ui = useI18n();
  const isMyTeam = (id: string | undefined, name: string) =>
    findTeamByIdOrName(teams, division.id, id, name)?.id === team.id;
  const standingRow = standings?.rows.find((r) => isMyTeam(r.teamId, r.teamName));

  const cutoff = getQualificationCutoff(division.format.regionalFinals);
  const isQualified = standingRow ? standingRow.rank <= cutoff : false;
  // Only the standings after the last tournament of the season decide who goes to the regional final
  const lastRanked = lastRankedTournament(division.schedule);
  const qualificationDecided =
    !!standings && !!lastRanked?.tournamentNumber && standings.tournamentNumber >= lastRanked.tournamentNumber;
  const nextTournament = findNextTournament(division.schedule);
  const daysToNext = nextTournament ? daysUntil(nextTournament.date) : null;
  const nextSchedule = nextTournament && schedules.find((s) => s.date === nextTournament.date);
  const nextSpot = nextSchedule ? findScheduleSpot(nextSchedule, team) : undefined;
  const nextVenues = nextSpot
    ? [{
        hostName: nextSpot.venue.venueName,
        hostSchoolId: nextSpot.venue.venueSchoolId,
        sectionsLabel: undefined,
      }]
    : nextTournament?.venues ?? [];
  // The published schedule of the next tournament confirms (or corrects) the projected section
  const projectedInfo = computeTeamSections(division, teams, tournaments).get(team.id);
  const sectionInfo = nextSpot ? confirmSection(projectedInfo, nextSpot.section.name) : projectedInfo;

  // Find latest tournament where this team played
  const latestTournament = tournaments[0];
  const latestSection = latestTournament?.sections.find((sec) =>
    sec.teams.some((t) => isMyTeam(t.teamId, t.teamName))
  );
  const latestTeamRow = latestSection?.teams.find((t) => isMyTeam(t.teamId, t.teamName));
  const latestMatches =
    latestSection?.matches.filter(
      (m) => m.teamAId === team.id || m.teamBId === team.id || m.teamASlot === latestTeamRow?.slot || m.teamBSlot === latestTeamRow?.slot
    ) ?? [];
  const latestFinal = latestSection?.finals.find(
    (f) => isMyTeam(f.teamAId, f.teamAName) || isMyTeam(f.teamBId, f.teamBName)
  );
  const latestPlace = latestSection && latestTeamRow && sectionPlace(latestSection, latestTeamRow.rank, isMyTeam);

  const schoolMap = new Map(schools.map((s) => [s.id, s]));
  const latestVenue =
    latestTournament &&
    tournamentVenues(latestTournament, schoolMap).find(
      (v) => !latestSection || v.sections.includes(latestSection.sectionName)
    );
  const heroName = team.suffix ? team.displayName : team.nickname || team.name;
  // Opponents named in the results sheet, displayed according to the name order preference when
  // the team is known.
  const opponentOf = (id: string | undefined, rawName: string) => {
    const opponent = findTeamByIdOrName(teams, division.id, id, rawName);
    return { name: opponent?.displayName ?? rawName, team: opponent };
  };

  return (
    <div className="space-y-6">
      {/* Team Hero Card */}
      <section
        className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-surface shadow-sm"
      >
        <div
          className="h-3 w-full"
          style={{
            background: `linear-gradient(90deg, ${team.primaryColor} 0%, ${team.primaryColor} 72%, ${team.secondaryColor} 72%, ${team.secondaryColor} 100%)`,
          }}
        />
        <div
          className="p-6 sm:p-8"
          style={{
            background: `radial-gradient(circle at top right, ${hexToRgba(team.primaryColor, 0.08)}, transparent 55%)`,
          }}
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <TeamBadge
                name={heroName}
                primaryColor={team.primaryColor}
                secondaryColor={team.secondaryColor}
                size="lg"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{ backgroundColor: team.primaryColor, color: textColorOn(team.primaryColor) }}
                  >
                    {ui.division(division.name)}
                  </span>
                  {sectionInfo && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        sectionInfo.movement === 'up'
                          ? 'bg-emerald-100 text-emerald-800'
                          : sectionInfo.movement === 'down'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-800'
                      }`}
                    >
                      {sectionInfo.movement === 'stay' || !sectionInfo.projectedSection
                        ? `${ui.section} ${sectionInfo.currentSection}`
                        : `${ui.section} ${sectionInfo.currentSection} → ${
                            sectionInfo.movement === 'up' ? '↑' : '↓'
                          } ${ui.section} ${sectionInfo.projectedSection}`}
                    </span>
                  )}
                  {school?.nickname && !heroName.startsWith(school.nickname) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      <Shield className="h-3 w-3" />
                      {school.nickname}
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-balance break-words text-slate-900 sm:text-3xl">
                  {heroName}
                </h2>
                <p className="mt-1.5 text-sm font-medium text-slate-700">
                  {school?.name ?? ui.noSchool}
                  {!team.suffix && school?.shortName && school.shortName !== heroName && ` (${school.shortName})`}
                </p>
              </div>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/80 bg-surface/90 p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>{ui.standings}</span>
                <Trophy className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold tabular-nums text-slate-900">
                  {standingRow ? ui.ordinal(standingRow.rank) : '—'}
                </span>
                <span className="text-sm text-slate-500">
                  / {standings?.rows.length || division.teamCount}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {standings?.label ? ui.afterTournament(standings.label) : ui.noStandings}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-surface/90 p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>{ui.setRecord}</span>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold tabular-nums text-slate-900">
                  {standingRow ? `${standingRow.setsWon}-${standingRow.setsLost}` : '—'}
                </span>
              </div>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                {standingRow
                  ? `${ui.pointsRatioAbbr}${ui.colon} ${ui.ratio(standingRow.pointsRatio)}`
                  : ui.noSets}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-surface/90 p-4 max-sm:col-span-2">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>{ui.regionalFinal}</span>
                <Medal className="h-4 w-4 text-indigo-600" />
              </div>
              <div className="mt-2">
                {standingRow ? (
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${
                      qualificationDecided
                        ? isQualified
                          ? 'border-transparent bg-emerald-100 text-emerald-800'
                          : 'border-transparent bg-amber-100 text-amber-800'
                        : isQualified
                          ? 'border-dashed border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-dashed border-amber-300 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {qualificationDecided
                      ? isQualified ? ui.qualified(cutoff) : ui.notQualified
                      : isQualified ? ui.inTop(cutoff) : ui.outside(cutoff)}
                  </span>
                ) : (
                  <span className="text-2xl font-bold text-slate-400">—</span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {standingRow && !qualificationDecided && lastRanked?.tournamentNumber
                  ? ui.decidedAfter(
                      ui.ordinal(lastRanked.tournamentNumber),
                      lastRanked.date ? ui.shortDate(lastRanked.date) : undefined
                    )
                  : division.format.regionalFinals
                    ? ui.calendar(division.format.regionalFinals)
                    : ui.topTeams(cutoff)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Latest and next tournaments, laid out alike: when, where, which section, then the games */}
      <div className="grid gap-6 lg:grid-cols-2">
        <TournamentCard
          icon={Trophy}
          iconClassName="bg-emerald-50 text-emerald-700"
          title={ui.lastTournament}
          footer={
            <>
              <CardLink onClick={() => onNavigate('tournaments', latestTournament?.date)}>{ui.fullResults}</CardLink>
              <CardLink onClick={() => onNavigate('standings')}>{ui.fullStandings}</CardLink>
            </>
          }
        >
          {latestTournament ? (
            <>
              <InfoBlock>
                <InfoRow icon={CalendarDays}>
                  <DateLine date={ui.date(latestTournament)} days={daysUntil(latestTournament.date)} />
                </InfoRow>
                <InfoRow icon={MapPin}>
                  <VenueLine
                    name={latestVenue?.school?.name ?? latestVenue?.name ?? latestTournament.venueName}
                    school={latestVenue?.school}
                  />
                </InfoRow>
                {latestSection && latestTeamRow && (
                  <InfoRow icon={Users}>
                    <InfoLine
                      aside={
                        latestPlace !== undefined && (
                          <StatusChip
                            title={ui.finalPlaceTitle(latestSection.sectionName)}
                            tone={MEDAL_TONES[latestPlace]}
                          >
                            {ui.finalPlace(ui.ordinal(latestPlace, true))}
                          </StatusChip>
                        )
                      }
                    >
                      <SectionChip>
                        {ui.section} {latestSection.sectionName}
                      </SectionChip>
                      {/* Without a final, the preliminary round decided the final position */}
                      {latestTeamRow.rank > 0 && (latestFinal || latestPlace === undefined) && (
                        <span className="text-xs font-semibold text-slate-600">
                          {ui.afterPrelims(ui.ordinal(latestTeamRow.rank))}
                        </span>
                      )}
                    </InfoLine>
                  </InfoRow>
                )}
              </InfoBlock>

              {latestSection && latestTeamRow ? (
                <div className="space-y-2.5">
                  <ListHeader title={ui.myResults} />
                  <GameList>
                    {latestMatches.map((m) => {
                      const isA = m.teamAId === team.id || m.teamASlot === latestTeamRow.slot;
                      const opponent = isA ? opponentOf(m.teamBId, m.teamBName) : opponentOf(m.teamAId, m.teamAName);
                      return (
                        <PlayedGame key={m.id} sets={m.sets.map((s) => (isA ? [s.a, s.b] : [s.b, s.a]))}>
                          <Opponent name={opponent.name} team={opponent.team} />
                        </PlayedGame>
                      );
                    })}
                    {latestFinal && (() => {
                      const isA = isMyTeam(latestFinal.teamAId, latestFinal.teamAName);
                      const opponent = isA
                        ? opponentOf(latestFinal.teamBId, latestFinal.teamBName)
                        : opponentOf(latestFinal.teamAId, latestFinal.teamAName);
                      return (
                        <PlayedGame
                          sets={latestFinal.sets.map((s) => (isA ? [s.a, s.b] : [s.b, s.a]))}
                          won={latestFinal.winnerSide && latestFinal.winnerSide === (isA ? 'A' : 'B')}
                        >
                          <GameTitle
                            title={ui.finalLabel(latestFinal.label)}
                            detail={
                              <>
                                {ui.against} <TeamLink team={opponent.team}>{opponent.name}</TeamLink>
                              </>
                            }
                          />
                        </PlayedGame>
                      );
                    })()}
                  </GameList>
                </div>
              ) : (
                <EmptyState>{ui.missingTeam}</EmptyState>
              )}
            </>
          ) : (
            <EmptyState>{ui.noResultsPdf}</EmptyState>
          )}
        </TournamentCard>

        <TournamentCard
          icon={CalendarClock}
          iconClassName="bg-sky-50 text-sky-700"
          title={ui.nextTournament}
          footer={
            <CardLink onClick={() => onNavigate('tournaments', nextTournament?.date || undefined)}>
              {nextSchedule ? ui.tournamentSchedule : ui.allTournaments}
            </CardLink>
          }
        >
          {nextTournament ? (
            <>
              <InfoBlock>
                <InfoRow icon={CalendarDays}>
                  <DateLine date={ui.date(nextTournament)} days={daysToNext} />
                  {nextTournament.isCRS && (
                    <p className="mt-1 text-xs font-semibold text-slate-700">{ui.regionalCRS}</p>
                  )}
                  {nextTournament.notes && (
                    <p className="mt-1 text-xs text-slate-600">{ui.calendar(nextTournament.notes)}</p>
                  )}
                </InfoRow>
                {nextVenues.length > 0 && (
                  <InfoRow icon={MapPin}>
                    {!nextSpot && (
                      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {ui.expectedHosts}
                      </div>
                    )}
                    <div className="space-y-3">
                      {nextVenues.map((v, idx) => {
                        const hostSchool = v.hostSchoolId ? schoolMap.get(v.hostSchoolId) : undefined;
                        const isTeamVenue =
                          !nextTournament.isCRS &&
                          v.sectionsLabel &&
                          sectionInfo?.projectedSection &&
                          venueSectionLetters(v.sectionsLabel).includes(sectionInfo.projectedSection);
                        return (
                          <VenueLine
                            key={idx}
                            name={hostSchool?.name || ui.calendar(v.hostName)}
                            school={hostSchool}
                            tags={
                              <>
                                {v.sectionsLabel && (
                                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                                    {ui.calendar(v.sectionsLabel)}
                                  </span>
                                )}
                                {isTeamVenue && sectionInfo.projectedSection && (
                                  <span
                                    className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                                    style={{ backgroundColor: team.primaryColor, color: textColorOn(team.primaryColor) }}
                                    title={ui.basedOnProjection(sectionInfo.projectedSection)}
                                  >
                                    {ui.myTeam}
                                  </span>
                                )}
                              </>
                            }
                            directions={v.hostName !== 'À confirmer' && <MapsLink school={hostSchool} name={v.hostName} />}
                          />
                        );
                      })}
                    </div>
                  </InfoRow>
                )}
                {sectionInfo?.projectedSection && (nextSpot || !nextTournament.isCRS) && (
                  <InfoRow icon={Users}>
                    <InfoLine aside={<StatusChip>{nextSpot ? ui.confirmed : ui.projected}</StatusChip>}>
                      <SectionChip>
                        {ui.section} {sectionInfo.projectedSection}
                        {nextSpot && ` · ${nextSpot.entry.seed}`}
                      </SectionChip>
                      {(sectionInfo.movement === 'up' || sectionInfo.movement === 'down') && (
                        <span
                          className={`text-xs font-bold ${
                            sectionInfo.movement === 'up' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                          title={ui.movement(
                            sectionInfo.currentSection,
                            sectionInfo.projectedSection,
                            sectionInfo.movement === 'up'
                          )}
                        >
                          {sectionInfo.movement === 'up' ? '↑' : '↓'} {ui.from} {sectionInfo.currentSection}
                        </span>
                      )}
                    </InfoLine>
                  </InfoRow>
                )}
              </InfoBlock>

              {nextSpot && (
                <div className="space-y-2.5">
                  <ListHeader title={ui.mySchedule} />
                  <MyScheduleGames spot={nextSpot} divisionId={division.id} teams={teams} />
                </div>
              )}
            </>
          ) : (
            <EmptyState>{ui.noNext}</EmptyState>
          )}
        </TournamentCard>
      </div>
    </div>
  );
}

interface TournamentCardProps {
  icon: LucideIcon;
  iconClassName: string;
  title: string;
  children: ReactNode;
  footer: ReactNode;
}

function TournamentCard({ icon: Icon, iconClassName, title, children, footer }: TournamentCardProps) {
  return (
    <section className="flex min-w-0 flex-col rounded-3xl border border-slate-200/80 bg-surface p-6 shadow-sm">
      <div className="flex items-center gap-2.5">
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconClassName}`}>
          <Icon className="h-5 w-5" />
        </div>
        <h3 className="text-base font-bold text-slate-900">{title}</h3>
      </div>
      <div className="mt-5 flex-1 space-y-5">{children}</div>
      <div className="mt-5 flex flex-wrap items-center gap-x-5">{footer}</div>
    </section>
  );
}

function CardLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="touch-target inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 hover:text-sky-900"
    >
      {children}
      <ArrowRight className="h-4 w-4" />
    </button>
  );
}

function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
      {children}
    </div>
  );
}

/** When, where and in which section the tournament is played. */
function InfoBlock({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-slate-200/70 rounded-2xl border border-slate-200/70 bg-slate-50 px-4">
      {children}
    </div>
  );
}

function InfoRow({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** The date of a tournament, and how far it is from today. */
function DateLine({ date, days }: { date: string; days: number | null }) {
  const ui = useI18n();
  const relative =
    days === null
      ? undefined
      : days === 0
        ? ui.todayEmphasis
        : days === 1
          ? ui.tomorrow
          : days === -1
            ? ui.yesterday
            : days > 0
              ? ui.inDays(days)
              : ui.daysAgo(-days);
  return (
    <InfoLine aside={relative && <StatusChip>{relative}</StatusChip>}>
      <span className="font-extrabold text-slate-900">{date}</span>
    </InfoLine>
  );
}

/** A fact about the tournament, and its status on the right: how far away it is, where the team finished… */
function InfoLine({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">{children}</div>
      {aside}
    </div>
  );
}

/** Gold, silver and bronze for the first three places. */
const MEDAL_TONES: Partial<Record<number, string>> = {
  1: 'border-amber-300 bg-amber-50 text-amber-800',
  2: 'border-slate-400 bg-slate-100 text-slate-800',
  3: 'border-orange-300 bg-orange-50 text-orange-800',
};

interface StatusChipProps {
  title?: string;
  /** Border, background and text colors. */
  tone?: string;
  children: ReactNode;
}

function StatusChip({ title, tone = 'border-slate-200 bg-surface text-slate-700', children }: StatusChipProps) {
  return (
    <span title={title} className={`whitespace-nowrap rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${tone}`}>
      {children}
    </span>
  );
}

interface VenueLineProps {
  name: string;
  school?: School;
  /** Sections played there, and whether the team plays there. */
  tags?: ReactNode;
  directions?: ReactNode;
}

function VenueLine({ name, school, tags, directions }: VenueLineProps) {
  const ui = useI18n();
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {tags}
          <span className="font-bold text-slate-900">{name}</span>
        </div>
        {school && <p className="mt-0.5 text-xs text-slate-600">{ui.address(school)}</p>}
      </div>
      {directions}
    </div>
  );
}

function SectionChip({ children }: { children: ReactNode }) {
  return (
    <span className="whitespace-nowrap rounded-md bg-ink px-2 py-0.5 text-xs font-bold text-white">{children}</span>
  );
}

function ListHeader({ title }: { title: string }) {
  return <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h4>;
}

interface PlayedGameProps {
  /** Set scores, the team's first. */
  sets: [number, number][];
  /** Outcome given by the results sheet, for a final; otherwise counted from the sets. */
  won?: boolean;
  children: ReactNode;
}

/** A played game in the same layout as a scheduled one: its result in place of its time. */
function PlayedGame({ sets, won, children }: PlayedGameProps) {
  const ui = useI18n();
  const setsWon = sets.filter(([own, opp]) => own > opp).length;
  const setsLost = sets.filter(([own, opp]) => opp > own).length;
  const played = sets.length > 0 || won !== undefined;
  const result = won ?? (setsWon === setsLost ? undefined : setsWon > setsLost);
  return (
    <GameRow
      lead={sets.length ? `${setsWon}-${setsLost}` : '—'}
      leadDetail={played && (result === undefined ? ui.tie : result ? ui.win : ui.loss)}
      tone={played ? (result === undefined ? 'text-amber-700' : result ? 'text-emerald-700' : 'text-rose-700') : undefined}
      wrapTrailing
      trailing={
        <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs tabular-nums">
          {sets.map(([own, opp], idx) => (
            <span
              key={idx}
              title={`Set ${idx + 1}${ui.colon} ${own}-${opp}`}
              className={own > opp ? 'font-bold text-slate-900' : 'font-medium text-slate-500'}
            >
              {own}-{opp}
            </span>
          ))}
        </div>
      }
    >
      {children}
    </GameRow>
  );
}
