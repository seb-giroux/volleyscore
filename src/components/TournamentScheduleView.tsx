import { useState, type CSSProperties } from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import type {
  ResolvedTeam,
  School,
  ScheduledGame,
  ScheduleSection,
  ScheduleTeam,
  ScheduleVenue,
  TournamentSchedule,
} from '../../shared/types.js';
import {
  buildGoogleMapsUrl,
  findTeamByIdOrName,
  formatSchoolAddress,
  formatSectionList,
  hexToRgba,
  schoolForSharedNickname,
  textColorOn,
  type TeamSectionInfo,
} from '../utils.js';
import { TeamBadge } from './TeamBadge.js';

/** "09:55" → "9 h 55". */
export function formatGameTime(time: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  return m ? `${Number(m[1])} h ${m[2]}` : time;
}

const isEntryOf = (team: ResolvedTeam, entry: ScheduleTeam) => {
  if (entry.teamId) return entry.teamId === team.id;
  const low = entry.teamName.trim().toLowerCase();
  return [team.name, ...team.aliases].some((n) => n.toLowerCase() === low);
};

/** Where a team plays in a tournament schedule: its host school, its section and its seed. */
export interface ScheduleSpot {
  venue: ScheduleVenue;
  section: ScheduleSection;
  entry: ScheduleTeam;
}

export function findScheduleSpot(
  schedule: TournamentSchedule,
  team: ResolvedTeam
): ScheduleSpot | undefined {
  for (const venue of schedule.venues) {
    for (const section of venue.sections) {
      const entry = section.teams.find((t) => isEntryOf(team, t));
      if (entry) return { venue, section, entry };
    }
  }
  return undefined;
}

/**
 * The section the team was given by the published schedule, in place of the projected one:
 * the movement is measured against the section of the latest tournament.
 */
export function confirmSection(
  info: TeamSectionInfo | undefined,
  section: string
): TeamSectionInfo {
  if (!info || info.source === 'initial') {
    return { currentSection: section, projectedSection: section, movement: 'stay', source: info?.source ?? 'initial' };
  }
  const movement =
    section === info.currentSection ? 'stay' : section < info.currentSection ? 'up' : 'down';
  return { ...info, projectedSection: section, movement };
}

const byTime = (a: ScheduledGame, b: ScheduledGame) =>
  a.time.localeCompare(b.time) ||
  (a.court ?? '').localeCompare(b.court ?? '', 'fr', { numeric: true });

/** Its round-robin games, and its section's placement games: one of them, depending on its rank. */
const isSpotGame = (spot: ScheduleSpot, g: ScheduledGame) =>
  g.sideA === spot.entry.seed ||
  g.sideB === spot.entry.seed ||
  (!!g.placement && g.section === spot.section.name);

/** Ranks of a placement game, in order: "2e B" and "1er B" → [1, 2]. */
const placementRanks = (g: ScheduledGame) =>
  [g.sideA, g.sideB].map((side) => parseInt(side, 10) || 0).sort((a, b) => a - b);

const ordinal = (rank: number) => (rank === 1 ? '1re' : `${rank}e`);

/** "Finale 1re–2e place", like the finals of the results sheets. */
const placementLabel = (g: ScheduledGame) => {
  const [low, high] = placementRanks(g);
  return `Finale ${ordinal(low)}–${ordinal(high)} place`;
};

interface ResolvedSide {
  name: string;
  team?: ResolvedTeam;
  schoolName?: string;
  /** Seed in the section ("A2"); none for a rank of a placement game ("1er B"). */
  seed?: string;
}

function resolveSide(
  venue: ScheduleVenue,
  side: string,
  divisionId: string,
  teams: ResolvedTeam[]
): ResolvedSide {
  for (const section of venue.sections) {
    const entry = section.teams.find((t) => t.seed === side);
    if (entry) {
      const team = findTeamByIdOrName(teams, divisionId, entry.teamId, entry.teamName);
      return {
        name: team?.displayName ?? entry.teamName,
        team,
        schoolName: team && schoolForSharedNickname(team, teams),
        seed: side,
      };
    }
  }
  return { name: side };
}

const highlightStyle = (color?: string): CSSProperties | undefined =>
  color ? { borderColor: hexToRgba(color, 0.45), backgroundColor: hexToRgba(color, 0.06) } : undefined;

function BestOfThree() {
  return (
    <span
      title="Match en 2 de 3 sets (les autres se jouent en 2 sets)"
      className="shrink-0 whitespace-nowrap rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
    >
      2 de 3
    </span>
  );
}

function MyTeamPill({ color }: { color: string }) {
  return (
    <span
      className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
      style={{ backgroundColor: color, color: textColorOn(color) }}
    >
      Mon équipe
    </span>
  );
}

export function MapsLink({ school, name }: { school?: School; name: string }) {
  return (
    <a
      href={buildGoogleMapsUrl(school, name)}
      target="_blank"
      rel="noreferrer"
      className="touch-target inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 transition hover:bg-sky-100"
    >
      <MapPin className="h-3.5 w-3.5" />
      Itinéraire
      <ExternalLink className="h-3 w-3 opacity-70" />
    </a>
  );
}

interface MyScheduleGamesProps {
  spot: ScheduleSpot;
  divisionId: string;
  /** Teams of the division, to name the opponents. */
  teams: ResolvedTeam[];
}

interface MyScheduleProps extends MyScheduleGamesProps {
  team: ResolvedTeam;
  schools: School[];
}

/** The followed team's day: its host school, its section and its games with their opponents. */
export function MySchedule({ spot, team, divisionId, teams, schools }: MyScheduleProps) {
  const school = schools.find((s) => s.id === spot.venue.venueSchoolId);

  return (
    <div className="space-y-3">
      <div
        className="flex flex-col gap-2 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
        style={highlightStyle(team.primaryColor)}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="whitespace-nowrap rounded-md bg-ink px-2 py-0.5 text-xs font-bold text-white">
              Section {spot.section.name} · {spot.entry.seed}
            </span>
            <span className="font-bold text-slate-900">{school?.name ?? spot.venue.venueName}</span>
          </div>
          {school && <p className="mt-1 text-xs text-slate-600">{formatSchoolAddress(school)}</p>}
        </div>
        <MapsLink school={school} name={spot.venue.venueName} />
      </div>

      <MyScheduleGames spot={spot} divisionId={divisionId} teams={teams} />
    </div>
  );
}

export function MyScheduleGames({ spot, divisionId, teams }: MyScheduleGamesProps) {
  const games = spot.venue.games.filter((g) => isSpotGame(spot, g)).sort(byTime);
  if (!games.length) {
    return <p className="text-sm text-slate-500">Aucun match de l’équipe dans l’horaire.</p>;
  }

  return (
    <ol className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80">
      {games.map((g, idx) => {
        const opponent = g.placement
          ? undefined
          : resolveSide(spot.venue, g.sideA === spot.entry.seed ? g.sideB : g.sideA, divisionId, teams);
        const [low, high] = placementRanks(g);
        return (
          <li key={`${g.time}-${g.number ?? idx}`} className="flex items-center gap-3 px-3.5 py-2.5">
            <div className="w-[4.25rem] shrink-0">
              <div className="text-sm font-extrabold tabular-nums text-slate-900">
                {formatGameTime(g.time)}
              </div>
              {g.court && <div className="truncate text-[11px] text-slate-500">{g.court}</div>}
            </div>
            <div className="min-w-0 flex-1">
              {opponent ? (
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 text-xs text-slate-500">contre</span>
                  <TeamBadge
                    name={opponent.name}
                    primaryColor={opponent.team?.primaryColor}
                    secondaryColor={opponent.team?.secondaryColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="line-clamp-2 text-sm font-bold text-slate-900">{opponent.name}</div>
                    {opponent.team?.secondaryName && (
                      <div className="truncate text-[11px] text-slate-500">{opponent.team.secondaryName}</div>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="text-sm font-bold text-slate-800">{placementLabel(g)}</div>
                  <div className="text-[11px] text-slate-500">
                    Si l’équipe termine {ordinal(low)} ou {ordinal(high)} de la section {g.section}
                  </div>
                </>
              )}
            </div>
            {g.bestOfThree && <BestOfThree />}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * One side of a game in the full schedule: its seed and team, or a section rank. A dot in the
 * team's color marks the followed team, so its name stays readable in narrow cells.
 */
function SideLine({ side, mine, color }: { side: ResolvedSide; mine: boolean; color?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      {side.seed ? (
        <>
          <span className="w-6 shrink-0 text-[11px] font-bold text-slate-400">{side.seed}</span>
          <TeamBadge
            name={side.name}
            primaryColor={side.team?.primaryColor}
            secondaryColor={side.team?.secondaryColor}
            size="sm"
          />
          <span
            className={`min-w-0 text-sm ${side.schoolName ? 'break-words' : 'truncate'} ${mine ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-800'}`}
            title={side.team?.secondaryName ? `${side.name} (${side.team.secondaryName})` : side.name}
          >
            {side.name}
            {side.schoolName && (
              <span className="block text-[11px] font-normal text-slate-500">{side.schoolName}</span>
            )}
          </span>
          {mine && color && (
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} title="Mon équipe">
              <span className="sr-only">Mon équipe</span>
            </span>
          )}
        </>
      ) : (
        <span className="text-sm font-semibold italic text-slate-500">{side.name}</span>
      )}
    </div>
  );
}

interface TournamentScheduleViewProps {
  schedule: TournamentSchedule;
  /** Teams of the division. */
  teams: ResolvedTeam[];
  schools: School[];
  followedTeam?: ResolvedTeam;
}

/**
 * The published game schedule of a tournament: a tab per host school (the followed team's one
 * first selected), with its sections, then its games by time slot, one column per court.
 */
export function TournamentScheduleView({
  schedule,
  teams,
  schools,
  followedTeam,
}: TournamentScheduleViewProps) {
  const spot = followedTeam ? findScheduleSpot(schedule, followedTeam) : undefined;
  const [venueIdx, setVenueIdx] = useState(() => (spot ? schedule.venues.indexOf(spot.venue) : 0));
  const venue = schedule.venues[venueIdx] ?? schedule.venues[0];
  if (!venue) return null;

  const school = schools.find((s) => s.id === venue.venueSchoolId);
  const color = followedTeam?.primaryColor;
  const mySpot = spot?.venue === venue ? spot : undefined;
  const courts = [...new Set(venue.games.map((g) => g.court ?? ''))].sort((a, b) =>
    a.localeCompare(b, 'fr', { numeric: true })
  );
  const slots: { time: string; games: ScheduledGame[] }[] = [];
  for (const g of [...venue.games].sort(byTime)) {
    const slot = slots.at(-1);
    if (slot?.time === g.time) slot.games.push(g);
    else slots.push({ time: g.time, games: [g] });
  }
  // At least two columns so a single-court venue doesn't stretch its games across the page
  const columns = Math.min(Math.max(courts.length, ...slots.map((s) => s.games.length), 2), 4);
  const hasBestOfThree = venue.games.some((g) => g.bestOfThree);

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm sm:p-6">
      <h3 className="text-base font-bold text-slate-900">Horaire des matchs</h3>

      {schedule.venues.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Écoles hôtes">
          {schedule.venues.map((v, idx) => {
            const active = v === venue;
            const host = schools.find((s) => s.id === v.venueSchoolId);
            return (
              <button
                key={v.venueName}
                role="tab"
                aria-selected={active}
                onClick={() => setVenueIdx(idx)}
                className={`touch-target inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm font-bold transition sm:px-4 sm:py-2 ${
                  active ? 'bg-ink text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>
                  {host?.name ?? v.venueName}
                  <span className={`font-semibold ${active ? 'text-white/70' : 'text-slate-500'}`}>
                    {' · '}
                    {formatSectionList(v.sections.map((s) => s.name))}
                  </span>
                </span>
                {spot?.venue === v && color && (
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white"
                    style={{ backgroundColor: color }}
                    title="Votre équipe joue à cette école"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Host school */}
      <div
        className="mt-4 flex flex-col gap-2 rounded-2xl border border-slate-200/80 p-3.5 sm:flex-row sm:items-center sm:justify-between"
        style={mySpot ? highlightStyle(color) : undefined}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
              {formatSectionList(venue.sections.map((s) => s.name))}
            </span>
            {mySpot && color && <MyTeamPill color={color} />}
            <span className="font-bold text-slate-900">{school?.name ?? venue.venueName}</span>
          </div>
          {school && <p className="mt-1 text-xs text-slate-600">{formatSchoolAddress(school)}</p>}
        </div>
        <MapsLink school={school} name={venue.venueName} />
      </div>

      {/* Sections and their seeds */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {venue.sections.map((section) => (
          <div key={section.name} className="rounded-2xl border border-slate-200/60 bg-slate-50 p-3">
            <div className="text-xs font-extrabold uppercase text-sky-800">Section {section.name}</div>
            <ol className="mt-2 space-y-1.5">
              {section.teams.map((entry) => {
                const side = resolveSide(venue, entry.seed, schedule.divisionId, teams);
                const mine = mySpot?.entry === entry;
                return (
                  <li
                    key={entry.seed}
                    className="-mx-1.5 rounded-lg px-1.5 py-0.5"
                    style={mine && color ? { backgroundColor: hexToRgba(color, 0.12) } : undefined}
                  >
                    <SideLine side={side} mine={mine} color={color} />
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>

      {/* Games by time slot: on wide screens, one column per court as in the RSEQ sheet */}
      <ol className="mt-5 divide-y divide-slate-100 border-t border-slate-100">
        {slots.map((slot) => {
          // A court can be printed twice in a slot (RSEQ typo): the games then follow each other
          const aligned = new Set(slot.games.map((g) => g.court ?? '')).size === slot.games.length;
          const cells = aligned
            ? courts.map((court) => slot.games.find((g) => (g.court ?? '') === court))
            : slot.games;
          return (
            <li key={slot.time} className="grid grid-cols-[3.75rem_minmax(0,1fr)] gap-3 py-3">
              <div className="pt-2 text-sm font-extrabold tabular-nums text-slate-900">
                {formatGameTime(slot.time)}
              </div>
              <div
                className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[repeat(var(--columns),minmax(0,1fr))]"
                style={{ '--columns': columns } as CSSProperties}
              >
                {cells.map((g, idx) => {
                  if (!g) return <div key={`empty-${idx}`} aria-hidden="true" className="max-lg:hidden" />;
                  const a = resolveSide(venue, g.sideA, schedule.divisionId, teams);
                  const b = resolveSide(venue, g.sideB, schedule.divisionId, teams);
                  const mine = mySpot ? isSpotGame(mySpot, g) : false;
                  return (
                    <div
                      key={`${g.number ?? idx}-${g.court ?? ''}`}
                      className="min-w-0 rounded-xl border border-slate-200/80 p-2.5"
                      style={mine ? highlightStyle(color) : undefined}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                        <span className="truncate">
                          {[g.court, `Section ${g.section}`, g.number !== undefined ? `#${g.number}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                        {g.bestOfThree && <BestOfThree />}
                      </div>
                      {g.placement && (
                        <div className="mt-1 text-xs font-bold text-amber-700">{placementLabel(g)}</div>
                      )}
                      <div className="mt-1.5 space-y-1">
                        <SideLine side={a} mine={mySpot?.entry.seed === g.sideA} color={color} />
                        <SideLine side={b} mine={mySpot?.entry.seed === g.sideB} color={color} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>
      {hasBestOfThree && (
        <p className="mt-2 text-xs text-slate-500">
          Les matchs se jouent en 2 sets, sauf ceux marqués <span className="font-semibold">2 de 3</span>.
        </p>
      )}
    </section>
  );
}
