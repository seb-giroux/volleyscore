import { useEffect, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ExternalLink,
  Grid3X3,
  List,
  MapPin,
  Scale,
  Trophy,
} from 'lucide-react';
import type {
  Division,
  ResolvedTeam,
  School,
  SetScore,
  TournamentResult,
} from '../../shared/types.js';
import {
  buildGoogleMapsUrl,
  findTeamByIdOrName,
  formatRatio,
  formatSchoolAddress,
  formatSectionList,
  formatVenueSummary,
  hexToRgba,
  textColorOn,
  tournamentVenues,
  venueLabels,
} from '../utils.js';
import { TeamBadge } from './TeamBadge.js';
import { SourcePdfLink } from './SourcePdfLink.js';

const TIE_BREAK_RULES = [
  {
    id: '6.2.1',
    text: "L'équipe ayant le meilleur quotient de sets gagnés et sets joués lors des sets joués entre les équipes à égalité se verra attribuer le meilleur classement.",
  },
  {
    id: '6.2.2',
    text: "Si l'égalité persiste, l'équipe ayant le meilleur quotient des points pour et contre dans les sets joués entre les équipes à égalité, se verra attribuer le meilleur classement.",
  },
  {
    id: '6.2.3',
    text: "Si l'égalité persiste, l'équipe ayant le meilleur quotient des points pour et contre de toutes les parties de la ronde préliminaire, se verra attribuer le meilleur classement.",
  },
  {
    id: '6.2.4',
    text: "Si l’égalité persiste toujours, un tirage au sort sera fait par le commissaire.",
  },
];

/** One team's line of a scoreboard: its points in each set, then its number of sets won. */
function ScoreLine({ sets, side }: { sets: SetScore[]; side: 'a' | 'b' }) {
  if (sets.length === 0) return null;
  const own = (s: SetScore) => (side === 'a' ? s.a : s.b);
  const opp = (s: SetScore) => (side === 'a' ? s.b : s.a);
  const won = sets.filter((s) => own(s) > opp(s)).length;
  const lost = sets.filter((s) => opp(s) > own(s)).length;
  return (
    <div className="flex shrink-0 items-center">
      <div className="flex items-center gap-0.5 lg:gap-1">
        {sets.map((s, idx) => (
          <span
            key={idx}
            title={`Set ${idx + 1} : ${own(s)}-${opp(s)}`}
            className={`w-[1.375rem] text-center text-sm tabular-nums lg:w-7 ${
              own(s) > opp(s) ? 'font-bold text-slate-900' : 'text-slate-500'
            }`}
          >
            <span className="sr-only">Set {idx + 1} : </span>
            {own(s)}
          </span>
        ))}
      </div>
      <span aria-hidden="true" className="mx-1.5 h-6 w-px bg-slate-300/80 lg:mx-2" />
      <span
        className={`w-4 text-right text-lg font-extrabold tabular-nums lg:w-5 lg:text-xl ${
          won > lost ? 'text-slate-900' : won === lost ? 'text-slate-600' : 'text-slate-400'
        }`}
      >
        <span className="sr-only">Sets gagnés : </span>
        {won}
      </span>
    </div>
  );
}

interface ResultsViewProps {
  division: Division;
  tournaments: TournamentResult[];
  /** Date of the tournament to show (from the URL); the latest one when absent or unknown. */
  selectedTournamentDate?: string;
  onSelectTournament: (date: string) => void;
  teams: ResolvedTeam[];
  schools: School[];
  followedTeam?: ResolvedTeam;
}

export function ResultsView({
  division,
  tournaments,
  selectedTournamentDate,
  onSelectTournament,
  teams,
  schools,
  followedTeam,
}: ResultsViewProps) {
  const [selectedSectionName, setSelectedSectionName] = useState<string>('');
  const [viewMode, setViewMode] = useState<'cards' | 'matrix'>('cards');
  const [onlyMyTeam, setOnlyMyTeam] = useState(false);

  const schoolMap = new Map(schools.map((s) => [s.id, s]));

  const tournament =
    tournaments.find((t) => t.date === selectedTournamentDate) ?? tournaments[0];

  // Auto-select the followed team's section whenever tournament or team changes
  useEffect(() => {
    if (!tournament) return;
    if (followedTeam) {
      const mySec = tournament.sections.find((sec) =>
        sec.teams.some(
          (st) =>
            st.teamId === followedTeam.id ||
            st.teamName.toLowerCase() === followedTeam.name.toLowerCase() ||
            followedTeam.aliases.some((a) => a.toLowerCase() === st.teamName.toLowerCase())
        )
      );
      if (mySec) {
        setSelectedSectionName(mySec.sectionName);
        return;
      }
    }
    setSelectedSectionName(tournament.sections[0]?.sectionName || '');
  }, [tournament?.id, followedTeam?.id]);

  if (!tournament) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-surface p-12 text-center">
        <Trophy className="mx-auto h-10 w-10 text-slate-300" />
        <h3 className="mt-3 text-lg font-bold text-slate-900">
          Aucun résultat de tournoi pour {division.name}
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Téléversez un PDF de résultats de tournoi dans la section <strong>Admin</strong> pour
          afficher les scores par section et les finales.
        </p>
      </div>
    );
  }

  const section =
    tournament.sections.find((s) => s.sectionName === selectedSectionName) ??
    tournament.sections[0];
  const venues = tournamentVenues(tournament, schoolMap);
  const venueNames = venueLabels(venues);

  const isFollowedMatch = (teamId?: string, teamName?: string) => {
    if (!followedTeam) return false;
    if (teamId && teamId === followedTeam.id) return true;
    if (teamName) {
      const low = teamName.toLowerCase();
      if (followedTeam.name.toLowerCase() === low) return true;
      if (followedTeam.aliases.some((a) => a.toLowerCase() === low)) return true;
    }
    return false;
  };

  const displayedMatches = section
    ? onlyMyTeam && followedTeam
      ? section.matches.filter(
          (m) =>
            isFollowedMatch(m.teamAId, m.teamAName) || isFollowedMatch(m.teamBId, m.teamBName)
        )
      : section.matches
    : [];

  return (
    <div className="space-y-6">
      {/* Header & Tournament selector */}
      <div className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm sm:p-6">
        {/* Title and selector share the first row; the date and venues get the full width below. */}
        <div className="grid grid-cols-1 gap-y-2 md:grid-cols-[minmax(0,auto)_minmax(0,auto)] md:items-center md:gap-x-4">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 md:col-start-1 md:row-start-1">
            Résultats des tournois — {division.name}
          </h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 md:col-span-2 md:row-start-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <Calendar className="h-4 w-4 text-sky-600" />
              {tournament.dateLabel}
            </span>
            {venues.map((v, i) => (
              <a
                key={v.school?.id ?? v.name}
                href={buildGoogleMapsUrl(v.school, v.name)}
                target="_blank"
                rel="noreferrer"
                title={v.school ? `${v.school.name} (${formatSchoolAddress(v.school)})` : v.name}
                className="inline-flex items-start gap-1.5 text-sky-700 hover:underline"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {venueNames[i]}
                  {venues.length > 1 && (
                    <span className="text-slate-500"> · {formatSectionList(v.sections)}</span>
                  )}
                  <ExternalLink className="ml-1.5 inline h-3 w-3 align-baseline opacity-70" />
                </span>
              </a>
            ))}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-end gap-2 md:col-start-2 md:row-start-1 md:mt-0">
            {tournaments.length > 1 && (
              <select
                value={tournament.date}
                onChange={(e) => onSelectTournament(e.target.value)}
                aria-label="Tournoi à afficher"
                className="min-w-0 max-w-full flex-1 rounded-xl border border-slate-300 bg-surface px-3 py-2 text-sm font-semibold text-slate-800 sm:flex-none sm:px-3.5 focus:border-sky-500 focus:outline-none"
              >
                {tournaments.map((t) => (
                  <option key={t.id} value={t.date}>
                    {t.dateLabel} — {formatVenueSummary(tournamentVenues(t, schoolMap))}
                  </option>
                ))}
              </select>
            )}
            <SourcePdfLink
              url={tournament.sourceUrl}
              title={`Ouvrir la feuille de résultats officielle du RSEQ : ${tournament.dateLabel}`}
            />
          </div>
        </div>

        {/* Section Tabs */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          {tournament.sections.map((sec) => {
            const hasMyTeam = sec.teams.some((st) => isFollowedMatch(st.teamId, st.teamName));
            const active = sec.sectionName === section?.sectionName;
            return (
              <button
                key={sec.sectionName}
                onClick={() => setSelectedSectionName(sec.sectionName)}
                className={`touch-target inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-bold transition sm:px-4 sm:py-2 ${
                  active
                    ? 'bg-ink text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>Section {sec.sectionName}</span>
                {hasMyTeam && (
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-2 ring-white"
                    style={{ backgroundColor: followedTeam?.primaryColor || '#38bdf8' }}
                    title="Votre équipe joue dans cette section"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {section && (
        <>
          {/* Section Finals */}
          {section.finals.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              {section.finals.map((f) => {
                const teamA = findTeamByIdOrName(teams, division.id, f.teamAId, f.teamAName);
                const teamB = findTeamByIdOrName(teams, division.id, f.teamBId, f.teamBName);
                const aWon = f.winnerSide === 'A';
                const bWon = f.winnerSide === 'B';
                return (
                  <div
                    key={f.id}
                    className="min-w-0 rounded-3xl border border-slate-200/80 bg-surface p-4 shadow-sm sm:p-5"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700">
                      <Trophy className="h-3.5 w-3.5" />
                      {f.label}
                    </span>

                    <div className="mt-4 space-y-2.5">
                      {[
                        {
                          side: 'a' as const,
                          label: f.teamASeedLabel,
                          name: teamA?.displayName || f.teamAName,
                          sub: teamA?.secondaryName,
                          obj: teamA,
                          won: aWon,
                        },
                        {
                          side: 'b' as const,
                          label: f.teamBSeedLabel,
                          name: teamB?.displayName || f.teamBName,
                          sub: teamB?.secondaryName,
                          obj: teamB,
                          won: bWon,
                        },
                      ].map((side) => (
                        <div
                          key={side.side}
                          className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 sm:px-3.5 ${
                            side.won
                              ? 'bg-emerald-50/80 border border-emerald-200'
                              : 'bg-slate-50 border border-slate-100'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="hidden w-7 shrink-0 text-xs font-bold text-slate-400 lg:inline">
                              {side.label}
                            </span>
                            <TeamBadge
                              name={side.name}
                              primaryColor={side.obj?.primaryColor}
                              secondaryColor={side.obj?.secondaryColor}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div
                                className={`line-clamp-2 text-sm ${
                                  side.won ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-600'
                                }`}
                              >
                                {side.name}
                              </div>
                              {(side.sub || side.label) && (
                                <div
                                  className={`truncate text-[11px] text-slate-500 ${side.sub ? '' : 'lg:hidden'}`}
                                >
                                  {side.label && (
                                    <span className="font-bold text-slate-400 lg:hidden">
                                      {side.label}
                                      {side.sub && ' · '}
                                    </span>
                                  )}
                                  {side.sub}
                                </div>
                              )}
                            </div>
                          </div>
                          <ScoreLine sets={f.sets} side={side.side} />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Preliminary Standings Table */}
          <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-surface shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
              <h3 className="text-base font-bold text-slate-900">
                Classement préliminaire
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pl-6 pr-2 text-center w-14">Rang</th>
                    <th className="py-3 px-3">Équipe</th>
                    <th className="py-3 px-2 text-center">SG</th>
                    <th className="py-3 px-2 text-center">SP</th>
                    <th className="py-3 px-2 text-center">PP</th>
                    <th className="py-3 px-2 text-center">PC</th>
                    <th className="py-3 px-2 text-center">PP/PC</th>
                    <th className="py-3 pl-2 pr-6 text-center">Éthique</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...section.teams]
                    .sort((a, b) => a.rank - b.rank)
                    .map((st) => {
                      const teamObj = findTeamByIdOrName(
                        teams,
                        division.id,
                        st.teamId,
                        st.teamName
                      );
                      const isMine = isFollowedMatch(st.teamId, st.teamName);
                      return (
                        <tr
                          key={st.slot}
                          style={
                            isMine && followedTeam
                              ? { backgroundColor: hexToRgba(followedTeam.primaryColor, 0.08) }
                              : undefined
                          }
                        >
                          <td className="py-3 pl-6 pr-2 text-center font-extrabold text-slate-900">
                            {st.rank}e
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <TeamBadge
                                name={teamObj?.displayName || st.teamName}
                                primaryColor={teamObj?.primaryColor}
                                secondaryColor={teamObj?.secondaryColor}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-bold text-slate-900">
                                    {teamObj?.displayName || st.teamName}
                                  </span>
                                  {isMine && (
                                    <span
                                      className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                                      style={{
                                        backgroundColor: followedTeam?.primaryColor || '#0284c7',
                                        color: textColorOn(followedTeam?.primaryColor || '#0284c7'),
                                      }}
                                    >
                                      Mon équipe
                                    </span>
                                  )}
                                </div>
                                {teamObj?.secondaryName && (
                                  <div className="text-[11px] text-slate-500">{teamObj.secondaryName}</div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-2 text-center font-bold tabular-nums text-emerald-700">
                            {st.setsWon}
                          </td>
                          <td className="py-3 px-2 text-center tabular-nums text-slate-600">
                            {st.setsLost}
                          </td>
                          <td className="py-3 px-2 text-center tabular-nums text-slate-700">
                            {st.pointsFor}
                          </td>
                          <td className="py-3 px-2 text-center tabular-nums text-slate-600">
                            {st.pointsAgainst}
                          </td>
                          <td className="py-3 px-2 text-center tabular-nums text-xs text-slate-600">
                            {formatRatio(st.pointsRatio)}
                          </td>
                          <td className="py-3 pl-2 pr-6 text-center tabular-nums text-slate-700">
                            {st.ethics}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Preliminary Matches (Cards or RSEQ Matrix) */}
          <div className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Matchs de la ronde préliminaire
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {followedTeam && viewMode === 'cards' && (
                  <label className="touch-target inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={onlyMyTeam}
                      onChange={(e) => setOnlyMyTeam(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Mon équipe seulement
                  </label>
                )}
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    onClick={() => setViewMode('cards')}
                    className={`touch-target inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                      viewMode === 'cards' ? 'bg-surface text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    Matchs
                  </button>
                  <button
                    onClick={() => setViewMode('matrix')}
                    className={`touch-target inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                      viewMode === 'matrix' ? 'bg-surface text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Grid3X3 className="h-3.5 w-3.5" />
                    Grille RSEQ
                  </button>
                </div>
              </div>
            </div>

            {viewMode === 'cards' ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {displayedMatches.map((m) => {
                  const teamA = findTeamByIdOrName(teams, division.id, m.teamAId, m.teamAName);
                  const teamB = findTeamByIdOrName(teams, division.id, m.teamBId, m.teamBName);
                  const highlight =
                    isFollowedMatch(m.teamAId, m.teamAName) ||
                    isFollowedMatch(m.teamBId, m.teamBName);
                  return (
                    <div
                      key={m.id}
                      className="min-w-0 rounded-2xl border p-4 transition"
                      style={
                        highlight && followedTeam
                          ? {
                              borderColor: hexToRgba(followedTeam.primaryColor, 0.45),
                              backgroundColor: hexToRgba(followedTeam.primaryColor, 0.04),
                            }
                          : { borderColor: 'var(--color-slate-200)' }
                      }
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <TeamBadge
                              name={teamA?.displayName || m.teamAName}
                              primaryColor={teamA?.primaryColor}
                              secondaryColor={teamA?.secondaryColor}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="line-clamp-2 text-sm font-bold text-slate-900">
                                {teamA?.displayName || m.teamAName}
                              </div>
                              {teamA?.secondaryName && (
                                <div className="truncate text-[11px] text-slate-500">{teamA.secondaryName}</div>
                              )}
                            </div>
                          </div>
                          <ScoreLine sets={m.sets} side="a" />
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <TeamBadge
                              name={teamB?.displayName || m.teamBName}
                              primaryColor={teamB?.primaryColor}
                              secondaryColor={teamB?.secondaryColor}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="line-clamp-2 text-sm font-bold text-slate-900">
                                {teamB?.displayName || m.teamBName}
                              </div>
                              {teamB?.secondaryName && (
                                <div className="truncate text-[11px] text-slate-500">{teamB.secondaryName}</div>
                              )}
                            </div>
                          </div>
                          <ScoreLine sets={m.sets} side="b" />
                        </div>
                      </div>
                    </div>
                  );
                })}
                {displayedMatches.length === 0 && (
                  <p className="col-span-full py-6 text-center text-sm text-slate-500">
                    Aucun match trouvé pour ce filtre dans la section {section.sectionName}.
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[620px] border-collapse text-center text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="border border-slate-200 px-3 py-2 text-left">Équipes</th>
                      {section.teams.map((t) => (
                        <th key={t.slot} className="border border-slate-200 px-3 py-2 font-bold">
                          {t.slot}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {section.teams.map((rowTeam) => (
                      <tr key={rowTeam.slot}>
                        <td className="border border-slate-200 px-3 py-2.5 text-left font-bold text-slate-900">
                          <span className="mr-2 text-slate-400">{rowTeam.slot}.</span>
                          {rowTeam.teamName}
                        </td>
                        {section.teams.map((colTeam) => {
                          if (rowTeam.slot === colTeam.slot) {
                            return (
                              <td
                                key={colTeam.slot}
                                className="border border-slate-200 bg-ink"
                              />
                            );
                          }
                          const match = section.matches.find(
                            (m) =>
                              (m.teamASlot === rowTeam.slot && m.teamBSlot === colTeam.slot) ||
                              (m.teamASlot === colTeam.slot && m.teamBSlot === rowTeam.slot)
                          );
                          if (!match) {
                            return (
                              <td
                                key={colTeam.slot}
                                className="border border-slate-200 text-slate-300"
                              >
                                —
                              </td>
                            );
                          }
                          const isA = match.teamASlot === rowTeam.slot;
                          return (
                            <td
                              key={colTeam.slot}
                              className="border border-slate-200 bg-amber-50/40 px-2 py-1.5 font-mono tabular-nums"
                            >
                              {match.sets.map((s, idx) => {
                                const left = isA ? s.a : s.b;
                                const right = isA ? s.b : s.a;
                                return (
                                  <div
                                    key={idx}
                                    className={
                                      left > right ? 'font-bold text-emerald-800' : 'text-slate-600'
                                    }
                                  >
                                    {left} – {right}
                                  </div>
                                );
                              })}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Tie-break rules */}
      <details className="group rounded-3xl border border-slate-200/80 bg-surface shadow-sm">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-3xl px-6 py-4 transition hover:bg-slate-50 group-open:rounded-b-none [&::-webkit-details-marker]:hidden">
          <span>
            <span className="inline-flex items-center gap-2 text-base font-bold text-slate-900">
              <Scale className="h-4 w-4 text-sky-600" />
              Bris d’égalité lors des tournois
            </span>
            <span className="mt-0.5 block text-xs font-medium text-slate-500">
              Règlement RSEQ, article 6.2
            </span>
          </span>
          <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
        </summary>
        <ol className="space-y-3 px-6 pb-6 pt-1">
          {TIE_BREAK_RULES.map((rule) => (
            <li key={rule.id} className="flex gap-3 text-sm leading-relaxed text-slate-700">
              <span className="mt-0.5 h-fit shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-slate-600">
                {rule.id}
              </span>
              <span>{rule.text}</span>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
