import type { ReactNode } from 'react';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Clock,
  ExternalLink,
  Info,
  MapPin,
  Trophy,
} from 'lucide-react';
import type {
  Division,
  ResolvedTeam,
  ScheduledTournament,
  School,
  TournamentResult,
  TournamentSchedule,
} from '../../shared/types.js';
import { handleLinkClick } from '../router.js';
import { horizontalScroller, revealInScroller } from '../scrollers.js';
import {
  buildGoogleMapsUrl,
  computeTeamSections,
  daysUntil,
  formatSchoolAddress,
  getTodayIso,
  hexToRgba,
  teamSheetLabel,
  textColorOn,
  venueSectionLetters,
} from '../utils.js';
import { ResultsView } from './ResultsView.js';
import { SourcePdfLink } from './SourcePdfLink.js';
import {
  confirmSection,
  findScheduleSpot,
  MySchedule,
  TournamentScheduleView,
} from './TournamentScheduleView.js';

/** A tournament of the season: from the calendar, with its game schedule and then its results once imported. */
interface SeasonEvent {
  date: string;
  dateLabel: string;
  /** "Tournoi 3" or "Finale CRS". */
  label: string;
  isCRS: boolean;
  scheduled?: ScheduledTournament;
  schedule?: TournamentSchedule;
  result?: TournamentResult;
}

type EventStatus = 'results' | 'next' | 'past' | 'upcoming';

const STATUS_LABELS: Record<EventStatus, string> = {
  results: 'résultats disponibles',
  next: 'prochain tournoi',
  past: 'terminé, résultats à venir',
  upcoming: 'à venir',
};

const shortDateFormat = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short' });
const formatShortDate = (iso: string) => shortDateFormat.format(new Date(`${iso}T12:00:00`));

/** The calendar's tournaments in date order, plus imported results and schedules missing from it. */
function buildSeasonEvents(
  calendar: ScheduledTournament[],
  tournaments: TournamentResult[],
  schedules: TournamentSchedule[]
): SeasonEvent[] {
  const events: Omit<SeasonEvent, 'label'>[] = calendar
    .filter((ev) => ev.date)
    .map((ev) => ({
      date: ev.date,
      dateLabel: ev.dateLabel,
      isCRS: ev.isCRS,
      scheduled: ev,
      result: tournaments.find((t) => t.date === ev.date),
    }));
  for (const t of tournaments) {
    if (!events.some((e) => e.date === t.date)) {
      events.push({ date: t.date, dateLabel: t.dateLabel, isCRS: false, result: t });
    }
  }
  for (const s of schedules) {
    const event = events.find((e) => e.date === s.date);
    if (event) event.schedule = s;
    else events.push({ date: s.date, dateLabel: s.dateLabel, isCRS: false, schedule: s });
  }
  events.sort((a, b) => a.date.localeCompare(b.date));
  let count = 0;
  return events.map((e) => {
    if (e.isCRS) return { ...e, label: 'Finale CRS' };
    count += 1;
    const n =
      e.scheduled?.tournamentNumber ??
      e.result?.tournamentNumber ??
      e.schedule?.tournamentNumber ??
      count;
    return { ...e, label: `Tournoi ${n}` };
  });
}

/** Without ?tournoi=: today's tournament, else the latest results, else the next one. */
function defaultEvent(events: SeasonEvent[], today: string) {
  return (
    events.find((e) => e.date === today) ??
    [...events].reverse().find((e) => e.result) ??
    events.find((e) => e.date >= today) ??
    events[0]
  );
}

interface TournamentsViewProps {
  division: Division;
  /** Imported results of the division, latest first. */
  tournaments: TournamentResult[];
  /** Published game schedules of the division's tournaments that have no results yet. */
  schedules: TournamentSchedule[];
  /** Date picked in the URL (?tournoi=); a default tournament is shown when absent. */
  selectedDate?: string;
  tournamentHref: (tournamentDate: string) => string;
  /** All teams (results resolve names across divisions). */
  teams: ResolvedTeam[];
  divisionTeams: ResolvedTeam[];
  schools: School[];
  followedTeam?: ResolvedTeam;
}

/**
 * The season's tournaments in one page: a timeline to pick one, then its results sheet, or its
 * game schedule (else its date and host schools) while it hasn't been played. The season format
 * is folded at the bottom.
 */
export function TournamentsView({
  division,
  tournaments,
  schedules,
  selectedDate,
  tournamentHref,
  teams,
  divisionTeams,
  schools,
  followedTeam,
}: TournamentsViewProps) {
  const today = getTodayIso();
  const events = buildSeasonEvents(division.schedule, tournaments, schedules);
  const nextDate = events.find((e) => e.date >= today && !e.result)?.date;
  const selected = events.find((e) => e.date === selectedDate) ?? defaultEvent(events, today);

  const statusOf = (e: SeasonEvent): EventStatus =>
    e.result ? 'results' : e.date === nextDate ? 'next' : e.date < today ? 'past' : 'upcoming';

  const header = (
    <>
      <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
        Tournois — {division.name}
      </h2>
      <p className="text-sm text-slate-600">Résultats, horaires et écoles hôtes de la saison</p>
      {events.length > 0 && (
        <nav
          ref={horizontalScroller}
          aria-label="Tournois de la saison"
          className="scrollbar-none scroll-fade-x -mx-5 mt-4 flex gap-2 overflow-x-auto overscroll-x-contain px-5 sm:-mx-6 sm:px-6"
        >
          {events.map((e) => {
            const status = statusOf(e);
            const active = e === selected;
            const href = tournamentHref(e.date);
            const iconClass = 'h-4 w-4 shrink-0';
            const icon =
              status === 'results' ? (
                <CheckCircle2 className={`${iconClass} ${active ? 'text-emerald-400' : 'text-emerald-600'}`} />
              ) : status === 'next' ? (
                <Clock className={`${iconClass} ${active ? 'text-sky-400' : 'text-sky-600'}`} />
              ) : e.isCRS ? (
                <Trophy className={`${iconClass} ${active ? 'text-amber-400' : 'text-amber-500'}`} />
              ) : status === 'past' ? (
                <CircleDashed className={`${iconClass} ${active ? 'text-white/70' : 'text-slate-400'}`} />
              ) : null;
            return (
              <a
                key={e.date}
                href={href}
                onClick={(ev) => handleLinkClick(ev, href)}
                aria-current={active ? 'page' : undefined}
                ref={active ? revealInScroller : undefined}
                className={`relative flex min-w-[7.25rem] flex-1 shrink-0 flex-col rounded-2xl border px-3 py-2 transition ${
                  active
                    ? 'border-transparent bg-ink text-white shadow-sm'
                    : status === 'next'
                      ? 'border-sky-300 bg-sky-50 text-slate-900 hover:bg-sky-100'
                      : 'border-slate-200 bg-surface text-slate-900 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`whitespace-nowrap text-xs font-semibold ${active ? 'text-white/75' : 'text-slate-500'}`}
                >
                  {e.label}
                </span>{' '}
                <span className="mt-0.5 flex items-center justify-between gap-1.5">
                  <span className="whitespace-nowrap text-base font-extrabold">
                    {formatShortDate(e.date)}
                  </span>
                  {icon}
                </span>
                <span className="sr-only">, {STATUS_LABELS[status]}</span>
              </a>
            );
          })}
        </nav>
      )}
    </>
  );

  return (
    <div className="space-y-6">
      {!selected ? (
        <div className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm sm:p-6">
          {header}
          <p className="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-500">
            Aucun tournoi programmé pour cette catégorie pour le moment.
          </p>
        </div>
      ) : selected.result ? (
        <ResultsView
          division={division}
          tournament={selected.result}
          header={header}
          teams={teams}
          schools={schools}
          followedTeam={followedTeam}
        />
      ) : (
        <UpcomingTournament
          event={selected}
          status={statusOf(selected)}
          header={header}
          division={division}
          tournaments={tournaments}
          divisionTeams={divisionTeams}
          schools={schools}
          followedTeam={followedTeam}
        />
      )}

      <SeasonFormat division={division} teams={divisionTeams} />
    </div>
  );
}

/**
 * A tournament without results yet: its date and status, then the followed team's games and the
 * full game schedule once published, else the host schools of the calendar and the projected section.
 */
function UpcomingTournament({
  event,
  status,
  header,
  division,
  tournaments,
  divisionTeams,
  schools,
  followedTeam,
}: {
  event: SeasonEvent;
  status: EventStatus;
  header: ReactNode;
  division: Division;
  tournaments: TournamentResult[];
  divisionTeams: ResolvedTeam[];
  schools: School[];
  followedTeam?: ResolvedTeam;
}) {
  const schoolMap = new Map(schools.map((s) => [s.id, s]));
  const days = daysUntil(event.date);
  const venues = event.scheduled?.venues ?? [];
  const schedule = event.schedule;
  const spot = schedule && followedTeam ? findScheduleSpot(schedule, followedTeam) : undefined;
  // The projection only holds for the next tournament, from the latest results; the published
  // schedule then confirms it
  const projected =
    status === 'next' && !event.isCRS && followedTeam
      ? computeTeamSections(division, divisionTeams, tournaments).get(followedTeam.id)
      : undefined;
  const sectionInfo = spot ? confirmSection(projected, spot.section.name) : schedule ? undefined : projected;

  const badge =
    days === 0
      ? { text: "Aujourd'hui", className: 'bg-sky-100 text-sky-800' }
      : status === 'next'
        ? {
            text: days === 1 ? 'Prochain · demain' : `Prochain · dans ${days} jours`,
            className: 'bg-sky-100 text-sky-800',
          }
        : status === 'past'
          ? { text: 'Terminé', className: 'bg-slate-100 text-slate-600' }
          : { text: 'À venir', className: 'bg-slate-100 text-slate-600' };

  return (
    <>
      <div className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm sm:p-6">
        {header}
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <Calendar className="h-4 w-4 text-sky-600" />
                {event.dateLabel}
              </span>
              {event.isCRS && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                  <Trophy className="h-3.5 w-3.5" />
                  Finale régionale
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${badge.className}`}
              >
                {status === 'next' && <Clock className="h-3.5 w-3.5" />}
                {badge.text}
              </span>
            </div>
            <SourcePdfLink
              url={schedule?.sourceUrl}
              title={`Ouvrir l’horaire officiel du RSEQ : ${event.dateLabel}`}
            />
          </div>
          {event.scheduled?.notes && (
            <p className="text-sm text-slate-600">{event.scheduled.notes}</p>
          )}
          {status === 'past' && (
            <p className="text-sm text-slate-600">
              Les résultats de ce tournoi ne sont pas encore disponibles.
            </p>
          )}
          {sectionInfo?.projectedSection && followedTeam && (
            <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-slate-700">
              <span>
                Section {spot ? '' : 'projetée '}de {followedTeam.displayName} :
              </span>
              <span
                className={`font-extrabold ${
                  sectionInfo.movement === 'up'
                    ? 'text-emerald-700'
                    : sectionInfo.movement === 'down'
                      ? 'text-rose-700'
                      : 'text-slate-900'
                }`}
              >
                Section {sectionInfo.projectedSection}
                {sectionInfo.movement === 'up'
                  ? ` (↑ de ${sectionInfo.currentSection})`
                  : sectionInfo.movement === 'down'
                    ? ` (↓ de ${sectionInfo.currentSection})`
                    : ''}
              </span>
            </p>
          )}
          {schedule && followedTeam && !spot && (
            <p className="text-sm text-slate-600">
              {followedTeam.displayName} n’a pas été repérée dans l’horaire publié : consultez
              l’horaire complet ci-dessous.
            </p>
          )}
        </div>
      </div>

      {spot && followedTeam && (
        <section className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm sm:p-6">
          <h3 className="inline-flex items-center gap-2 text-base font-bold text-slate-900">
            <CalendarClock className="h-4 w-4 text-sky-600" />
            Horaire de {followedTeam.displayName}
          </h3>
          <div className="mt-4">
            <MySchedule
              spot={spot}
              team={followedTeam}
              divisionId={division.id}
              teams={divisionTeams}
              schools={schools}
            />
          </div>
        </section>
      )}

      {schedule ? (
        <TournamentScheduleView
          key={`${schedule.id}-${followedTeam?.id ?? ''}`}
          schedule={schedule}
          teams={divisionTeams}
          schools={schools}
          followedTeam={followedTeam}
        />
      ) : (
        venues.length > 0 && (
        <section className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm sm:p-6">
          <h3 className="inline-flex items-center gap-2 text-base font-bold text-slate-900">
            <MapPin className="h-4 w-4 text-sky-600" />
            Écoles hôtes
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {venues.map((v, idx) => {
              const hostSchool = v.hostSchoolId ? schoolMap.get(v.hostSchoolId) : undefined;
              const isTbd = /confirmer/i.test(v.hostName);
              const teamColor =
                followedTeam &&
                sectionInfo?.projectedSection &&
                venueSectionLetters(v.sectionsLabel).includes(sectionInfo.projectedSection)
                  ? followedTeam.primaryColor
                  : undefined;
              return (
                <div
                  key={idx}
                  className="flex min-w-0 flex-col justify-between gap-2 rounded-2xl border border-slate-200/80 bg-surface/90 p-3.5"
                  style={
                    teamColor
                      ? {
                          borderColor: hexToRgba(teamColor, 0.45),
                          backgroundColor: hexToRgba(teamColor, 0.04),
                        }
                      : undefined
                  }
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        {v.sectionsLabel}
                      </span>
                      {teamColor && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                          style={{ backgroundColor: teamColor, color: textColorOn(teamColor) }}
                          title={`Selon la section projetée de ${followedTeam?.displayName} (Section ${sectionInfo?.projectedSection})`}
                        >
                          Mon équipe
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 font-bold text-slate-900">
                      {hostSchool?.name || v.hostName}
                    </div>
                    {hostSchool && (
                      <div className="mt-0.5 text-xs text-slate-500">
                        {formatSchoolAddress(hostSchool)}
                      </div>
                    )}
                  </div>
                  {!isTbd && (
                    <a
                      href={buildGoogleMapsUrl(hostSchool, v.hostName)}
                      target="_blank"
                      rel="noreferrer"
                      className="touch-target inline-flex w-fit items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 hover:underline"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Ouvrir dans Google Maps
                      <ExternalLink className="h-3 w-3 opacity-70" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </section>
        )
      )}
    </>
  );
}

/** Season format and initial sections, folded: reference information rarely needed. */
function SeasonFormat({ division, teams }: { division: Division; teams: ResolvedTeam[] }) {
  const fields = [
    ['Nombre d’équipes', division.format.teamCountLabel || `${division.teamCount}`],
    ['Formule de classement', division.format.rankingFormula],
    ['Finale régionale', division.format.regionalFinals],
    ['1er tournoi', division.format.firstTournamentRule],
    ['Semage 1er tournoi', division.format.firstTournamentSeeding],
    ['Semage 2e tournoi', division.format.secondTournamentSeeding],
    ['Semage saison', division.format.seasonSeeding],
  ].filter(([, val]) => Boolean(val));
  const sectionKeys = Object.keys(division.initialSections).sort();

  return (
    <details className="group rounded-3xl border border-slate-200/80 bg-surface shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-3xl px-6 py-4 transition hover:bg-slate-50 group-open:rounded-b-none [&::-webkit-details-marker]:hidden">
        <span>
          <span className="inline-flex items-center gap-2 text-base font-bold text-slate-900">
            <Info className="h-4 w-4 text-sky-600" />
            Format de la saison
          </span>
          <span className="mt-0.5 block text-xs font-medium text-slate-500">
            Classement, finale régionale, semage et sections initiales
          </span>
        </span>
        <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-6 px-6 pb-6 pt-1">
        <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm md:grid-cols-2">
          {fields.map(([label, val]) => (
            <div key={label} className="border-b border-slate-100 pb-2.5">
              <dt className="text-xs font-semibold text-slate-500">{label}</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{val}</dd>
            </div>
          ))}
        </dl>

        {sectionKeys.length > 0 && (
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
              Sections initiales (1er tournoi)
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {sectionKeys.map((letter) => (
                <div key={letter} className="rounded-2xl border border-slate-200/60 bg-slate-50 p-3">
                  <div className="text-xs font-extrabold uppercase text-sky-800">
                    Section {letter}
                  </div>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                    {division.initialSections[letter].map((teamName, i) => (
                      <li key={i} className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                        <span>{teamSheetLabel(teams, division.id, teamName)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
