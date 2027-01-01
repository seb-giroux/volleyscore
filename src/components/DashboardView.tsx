import { useI18n } from '../i18n.js';
import type { ReactNode } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  MapPin,
  Shield,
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
  findTeamResult,
  getQualificationCutoff,
  hexToRgba,
  lastRankedTournament,
  textColorOn,
  tournamentVenues,
  venueSectionLetters,
} from '../utils.js';
import { PlayedGames } from './GameList.js';
import { TeamBadge } from './TeamBadge.js';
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

  const latestTournament = tournaments[0];
  const latestResult = latestTournament && findTeamResult([latestTournament], isMyTeam);
  const latestSection = latestResult?.section;
  const latestTeamRow = latestResult?.row;
  const latestPlace = latestResult?.place;
  const latestFinal = latestSection?.finals.find(
    (f) => isMyTeam(f.teamAId, f.teamAName) || isMyTeam(f.teamBId, f.teamBName)
  );

  const schoolMap = new Map(schools.map((s) => [s.id, s]));
  const latestVenue =
    latestTournament &&
    tournamentVenues(latestTournament, schoolMap).find(
      (v) => !latestSection || v.sections.includes(latestSection.sectionName)
    );
  const heroName = team.suffix ? team.displayName : team.nickname || team.name;

  return (
    <div className="space-y-6">
      {/* Team Hero Card */}
      <section className="relative overflow-hidden rounded-2xl border border-black/10 bg-hero text-white shadow-md dark:border-white/10">
        <div
          className="p-6 sm:p-7"
          style={{
            background: `radial-gradient(circle at top right, ${hexToRgba(team.primaryColor, 0.16)}, transparent 58%)`,
          }}
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <div className="rounded-2xl ring-2 ring-gold/60">
                <TeamBadge
                  name={heroName}
                  primaryColor={team.primaryColor}
                  secondaryColor={team.secondaryColor}
                  size="lg"
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold"
                    style={{ backgroundColor: team.primaryColor, color: textColorOn(team.primaryColor) }}
                  >
                    {ui.division(division.name)}
                  </span>
                  {sectionInfo && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        sectionInfo.movement === 'up'
                          ? 'bg-[#d8efe2] text-[#114b31]'
                          : sectionInfo.movement === 'down'
                            ? 'bg-[#f6dcd3] text-[#842617]'
                            : 'bg-white/15 text-white'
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
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-medium text-white/90">
                      <Shield className="h-3 w-3" />
                      {school.nickname}
                    </span>
                  )}
                </div>
                <h2 className="mt-2 flex items-center gap-2 text-2xl font-extrabold tracking-tight text-balance break-words text-white sm:text-3xl">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full bg-rose-400"
                  />
                  <span>{heroName}</span>
                </h2>
                <p className="mt-1 text-sm font-medium text-white/75">
                  {school?.name ?? ui.noSchool}
                  {!team.suffix && school?.shortName && school.shortName !== heroName && ` (${school.shortName})`}
                </p>
              </div>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="mt-6 grid grid-cols-2 gap-4 border-y border-white/15 py-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-white/15">
            <div className="sm:pr-6">
              <div className="text-xs font-semibold text-white/65">{ui.standings}</div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold tabular-nums text-white sm:text-[1.75rem]">
                  {standingRow ? ui.ordinal(standingRow.rank) : '—'}
                </span>
                <span className="text-sm font-semibold text-white/65">
                  / {standings?.rows.length || division.teamCount}
                </span>
              </div>
              <p className="mt-1 text-xs text-white/65">
                {standings?.label ? ui.afterTournament(standings.label) : ui.noStandings}
              </p>
            </div>

            <div className="sm:px-6">
              <div className="text-xs font-semibold text-white/65">{ui.setRecord}</div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold tabular-nums text-white sm:text-[1.75rem]">
                  {standingRow ? `${standingRow.setsWon}–${standingRow.setsLost}` : '—'}
                </span>
              </div>
              <p className="mt-1 text-xs tabular-nums text-white/65">
                {standingRow
                  ? `${ui.pointsRatioAbbr}${ui.colon} ${ui.ratio(standingRow.pointsRatio)}`
                  : ui.noSets}
              </p>
            </div>

            <div className="max-sm:col-span-2 max-sm:border-t max-sm:border-white/15 max-sm:pt-4 sm:pl-6">
              <div className="text-xs font-semibold text-white/65">{ui.regionalFinal}</div>
              <div className="mt-1.5">
                {standingRow ? (
                  <span className="text-lg font-extrabold text-white sm:text-xl">
                    {qualificationDecided
                      ? isQualified ? ui.qualified(cutoff) : ui.notQualified
                      : isQualified ? ui.inTop(cutoff) : ui.outside(cutoff)}
                  </span>
                ) : (
                  <span className="text-2xl font-bold text-white/40">—</span>
                )}
              </div>
              <p className="mt-1 text-xs text-white/65">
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

      {/* Court timeline bar linking latest and next tournament */}
      {latestTournament?.date && nextTournament?.date && (
        <div
          aria-hidden="true"
          className="hidden items-center gap-3 px-2 text-xs font-semibold text-slate-600 lg:flex"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-brand bg-surface dark:border-gold-bright" />
            <span>{ui.shortDate(latestTournament.date)}</span>
          </span>
          <span className="h-px flex-1 bg-gold/80" />
          <span className="flex items-center gap-2 whitespace-nowrap">
            <span>{ui.shortDate(nextTournament.date)}</span>
            <span className="h-2.5 w-2.5 rounded-full border-2 border-brand bg-surface dark:border-gold-bright" />
          </span>
        </div>
      )}

      {/* Latest and next tournaments, laid out alike: when, where, which section, then the games */}
      <div className="grid gap-6 lg:grid-cols-2">
        <TournamentCard
          icon={Trophy}
          iconClassName="text-emerald-700"
          title={ui.lastTournament}
          footer={
            <CardLink onClick={() => onNavigate('tournaments', latestTournament?.date)}>{ui.fullResults}</CardLink>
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
                  <PlayedGames team={team} teams={teams} section={latestSection} row={latestTeamRow} />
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
          iconClassName="text-rose-600"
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
    <section className="flex min-w-0 flex-col rounded-2xl border border-slate-200/90 bg-surface p-6 shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-slate-200/70 pb-3.5">
        <Icon className={`h-5 w-5 shrink-0 ${iconClassName}`} />
        <h3 className="text-base font-bold text-slate-900">{title}</h3>
      </div>
      <div className="mt-2 flex-1 space-y-5">{children}</div>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 pt-1">{footer}</div>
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
  return <div className="divide-y divide-slate-200/70 border-b border-slate-200/70">{children}</div>;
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
