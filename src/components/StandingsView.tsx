import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  RotateCcw,
  Star,
  Trophy,
} from 'lucide-react';
import type {
  Division,
  DivisionStandings,
  ResolvedTeam,
  School,
  StandingRow,
  TournamentResult,
} from '../../shared/types.js';
import {
  computeTeamSections,
  findTeamByIdOrName,
  formatRatio,
  getQualificationCutoff,
  hexToRgba,
  textColorOn,
  type TeamSectionInfo,
} from '../utils.js';
import { TeamBadge } from './TeamBadge.js';
import { SourcePdfLink } from './SourcePdfLink.js';

interface StandingsViewProps {
  division: Division;
  /** Most recent standings of the division. */
  standings?: DivisionStandings;
  /** Every standings kept for the division this season, oldest tournament first. */
  standingsHistory?: DivisionStandings[];
  tournaments: TournamentResult[];
  teams: ResolvedTeam[];
  schools: School[];
  followedTeamId: string;
  onSelectTeam: (teamId: string) => void;
}

type SortKey =
  | 'rank'
  | 'teamName'
  | 'section'
  | 'gamesPlayed'
  | 'setsWon'
  | 'setsLost'
  | 'setsRatio'
  | 'pointsFor'
  | 'pointsAgainst'
  | 'pointsRatio'
  | 'ethics'
  | 'rankingPoints'
  | 'totalPoints';

type SortDir = 'asc' | 'desc';

const DEFAULT_DIR: Record<SortKey, SortDir> = {
  rank: 'asc',
  teamName: 'asc',
  section: 'asc',
  gamesPlayed: 'desc',
  setsWon: 'desc',
  setsLost: 'asc',
  setsRatio: 'desc',
  pointsFor: 'desc',
  pointsAgainst: 'asc',
  pointsRatio: 'desc',
  ethics: 'desc',
  rankingPoints: 'desc',
  totalPoints: 'desc',
};

function sectionPillColor(letter: string): string {
  switch (letter.toUpperCase()) {
    case 'A':
      return 'bg-sky-100 text-sky-900 border-sky-200';
    case 'B':
      return 'bg-indigo-100 text-indigo-900 border-indigo-200';
    case 'C':
      return 'bg-slate-100 text-slate-800 border-slate-200';
    default:
      return 'bg-amber-50 text-amber-900 border-amber-200';
  }
}

export function StandingsView({
  division,
  standings: latestStandings,
  standingsHistory = [],
  tournaments,
  teams,
  schools,
  followedTeamId,
  onSelectTeam,
}: StandingsViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [selectedTournament, setSelectedTournament] = useState<number | null>(null);

  const standings =
    (selectedTournament !== null &&
      standingsHistory.find((s) => s.tournamentNumber === selectedTournament)) ||
    latestStandings;
  const isLatest = standings === latestStandings;

  const cutoff = getQualificationCutoff(division.format.regionalFinals);
  const schoolMap = new Map(schools.map((s) => [s.id, s]));

  const sectionMap = useMemo(
    () => computeTeamSections(division, teams, tournaments),
    [division, teams, tournaments]
  );

  // Sections reflect the latest results, so they are meaningless next to an older standings
  const hasSections = sectionMap.size > 0 && isLatest;

  const getRowSection = (row: StandingRow): TeamSectionInfo | undefined => {
    const teamObj = findTeamByIdOrName(teams, division.id, row.teamId, row.teamName);
    return (
      (teamObj && sectionMap.get(teamObj.id)) ||
      (row.teamId && sectionMap.get(row.teamId)) ||
      sectionMap.get(row.teamName.toLowerCase())
    );
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(DEFAULT_DIR[key]);
    }
  };

  const getRowDisplayName = (row: StandingRow): string => {
    const teamObj = findTeamByIdOrName(teams, division.id, row.teamId, row.teamName);
    return teamObj?.displayName || row.teamName;
  };

  const sortedRows = useMemo(() => {
    if (!standings) return [];
    const copy = [...standings.rows];
    const dir = sortDir === 'asc' ? 1 : -1;
    copy.sort((a: StandingRow, b: StandingRow) => {
      let cmp = 0;
      if (sortKey === 'teamName') {
        cmp = getRowDisplayName(a).localeCompare(getRowDisplayName(b), 'fr', {
          sensitivity: 'base',
        });
      } else if (sortKey === 'section') {
        const secA = getRowSection(a)?.projectedSection || getRowSection(a)?.currentSection || 'ZZ';
        const secB = getRowSection(b)?.projectedSection || getRowSection(b)?.currentSection || 'ZZ';
        cmp = secA.localeCompare(secB, 'fr');
      } else {
        cmp = a[sortKey] - b[sortKey];
      }
      if (cmp !== 0) return cmp * dir;
      return a.rank - b.rank;
    });
    return copy;
  }, [standings, sortKey, sortDir, teams, division.id, sectionMap]);

  const isDefaultSort = sortKey === 'rank' && sortDir === 'asc';

  if (!standings || standings.rows.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-surface p-12 text-center">
        <Trophy className="mx-auto h-10 w-10 text-slate-300" />
        <h3 className="mt-3 text-lg font-bold text-slate-900">
          Aucun classement disponible pour {division.name}
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Importez un fichier PDF de classement dans l'onglet <strong>Admin</strong> pour afficher le
          classement général de cette division.
        </p>
      </div>
    );
  }

  const renderSortHeader = (
    key: SortKey,
    label: string,
    opts?: { title?: string; align?: 'left' | 'center'; className?: string }
  ) => {
    const active = sortKey === key;
    const align = opts?.align ?? 'center';
    return (
      <th
        className={`py-3 ${opts?.className ?? 'px-2'} ${align === 'left' ? 'text-left' : 'text-center'}`}
        title={opts?.title}
        aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <button
          type="button"
          onClick={() => handleSort(key)}
          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 uppercase tracking-wider transition select-none ${
            active
              ? 'bg-slate-200/80 text-slate-900 font-extrabold'
              : 'text-slate-500 hover:bg-slate-200/50 hover:text-slate-800'
          }`}
        >
          <span>{label}</span>
          {active &&
            (sortDir === 'asc' ? (
              <ArrowUp className="h-3 w-3 shrink-0" />
            ) : (
              <ArrowDown className="h-3 w-3 shrink-0" />
            ))}
        </button>
      </th>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Classement général — {division.name}
          </h2>
          <p className="text-sm text-slate-600">
            {standingsHistory.length > 1 ? (
              <select
                value={standings.tournamentNumber}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setSelectedTournament(n === latestStandings?.tournamentNumber ? null : n);
                  if (sortKey === 'section') {
                    setSortKey('rank');
                    setSortDir('asc');
                  }
                }}
                aria-label="Classement à afficher"
                className="mr-1 rounded-lg border border-slate-300 bg-surface py-1 pl-2 pr-7 text-sm font-semibold text-slate-800"
              >
                {[...standingsHistory].reverse().map((s) => (
                  <option key={s.tournamentNumber} value={s.tournamentNumber}>
                    {s.label} · Tournoi #{s.tournamentNumber}
                  </option>
                ))}
              </select>
            ) : (
              <>
                {standings.label} · Tournoi #{standings.tournamentNumber}
              </>
            )}
            {division.format.regionalFinals ? ` · ${division.format.regionalFinals}` : ''}
            <SourcePdfLink
              url={standings.sourceUrl}
              title={`Ouvrir le PDF officiel du RSEQ : ${standings.label}`}
              className="ml-2 rounded-lg px-2.5 py-1 align-middle"
            />
          </p>
          {!isLatest && latestStandings && (
            <p className="mt-1.5 inline-flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
              Classement historique — ce n'est pas le plus récent.
              <button
                type="button"
                onClick={() => setSelectedTournament(null)}
                className="font-bold underline hover:text-amber-950"
              >
                Voir le classement après le tournoi #{latestStandings.tournamentNumber}
              </button>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
          {!isDefaultSort && (
            <button
              type="button"
              onClick={() => {
                setSortKey('rank');
                setSortDir('asc');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-surface px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3 w-3" />
              Tri officiel (Rang)
            </button>
          )}
          {hasSections && (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-emerald-700">↑ Montée</span>
              <span>·</span>
              <span className="font-semibold text-rose-600">↓ Descente</span>
              <span>(prochain tournoi)</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span>Zone Finale régionale (Top {cutoff})</span>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-surface shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold">
                {renderSortHeader('rank', 'Rang', { className: 'pl-4 pr-2 w-20' })}
                {renderSortHeader('teamName', 'Équipe', { align: 'left', className: 'px-3' })}
                {hasSections &&
                  renderSortHeader('section', 'Section', {
                    title: 'Section actuelle → Section projetée au prochain tournoi',
                    className: 'px-2',
                  })}
                {renderSortHeader('gamesPlayed', 'PJ', { title: 'Parties jouées' })}
                {renderSortHeader('setsWon', 'SG', { title: 'Sets gagnés' })}
                {renderSortHeader('setsLost', 'SP', { title: 'Sets perdus' })}
                {renderSortHeader('setsRatio', 'SG/SJ', {
                  title: 'Quotient sets gagnés / joués',
                })}
                {renderSortHeader('pointsFor', 'PP', { title: 'Points pour' })}
                {renderSortHeader('pointsAgainst', 'PC', { title: 'Points contre' })}
                {renderSortHeader('pointsRatio', 'PP/PC', {
                  title: 'Quotient points pour / contre',
                })}
                {renderSortHeader('ethics', 'Éthique')}
                {renderSortHeader('rankingPoints', 'Pts clas.', { title: 'Points classement' })}
                {renderSortHeader('totalPoints', 'Total', { className: 'pl-2 pr-4' })}
                <th className="py-3.5 pr-4 text-right w-14 text-[11px] uppercase tracking-wider text-slate-500">
                  Suivi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedRows.map((row, idx) => {
                const teamObj = findTeamByIdOrName(teams, division.id, row.teamId, row.teamName);
                const school = teamObj?.schoolId ? schoolMap.get(teamObj.schoolId) : undefined;
                const isFollowed = teamObj?.id === followedTeamId;
                const secInfo = hasSections ? getRowSection(row) : undefined;
                const isCutoffBoundary =
                  isDefaultSort && row.rank === cutoff && idx < sortedRows.length - 1;

                return (
                  <tr
                    key={`${row.rank}-${row.teamName}`}
                    className={`transition hover:bg-slate-50/90 ${
                      isCutoffBoundary ? 'border-b-2 border-b-emerald-400/70' : ''
                    }`}
                    style={
                      isFollowed && teamObj
                        ? {
                            backgroundColor: hexToRgba(teamObj.primaryColor, 0.08),
                          }
                        : undefined
                    }
                  >
                    <td className="py-3 pl-4 pr-2 text-center">
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold tabular-nums ${
                          row.rank === 1
                            ? 'bg-amber-100 text-amber-800'
                            : row.rank === 2
                              ? 'bg-slate-200 text-slate-800'
                              : row.rank === 3
                                ? 'bg-orange-100 text-orange-800'
                                : row.rank <= cutoff
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {row.rank}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-3">
                        <TeamBadge
                          name={teamObj?.displayName || row.teamName}
                          primaryColor={teamObj?.primaryColor}
                          secondaryColor={teamObj?.secondaryColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900 truncate">
                              {teamObj?.displayName || row.teamName}
                            </span>
                            {teamObj?.hasNameOverride &&
                              teamObj.nickname &&
                              !teamObj.displayName
                                .toLowerCase()
                                .includes(teamObj.nickname.toLowerCase()) && (
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                  {teamObj.nickname}
                                </span>
                              )}
                            {isFollowed && (
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                                style={{
                                  backgroundColor: teamObj?.primaryColor || '#0284c7',
                                  color: textColorOn(teamObj?.primaryColor || '#0284c7'),
                                }}
                              >
                                Mon équipe
                              </span>
                            )}
                          </div>
                          {school && (
                            <div className="text-xs text-slate-500 truncate">
                              {teamObj?.secondaryName ?? school.name} · {school.city}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    {hasSections && (
                      <td className="py-3 px-2 text-center whitespace-nowrap">
                        {secInfo ? (
                          secInfo.movement === 'stay' || !secInfo.projectedSection ? (
                            <span
                              className={`inline-flex h-6 min-w-[1.6rem] items-center justify-center rounded-md border px-1.5 text-xs font-extrabold ${sectionPillColor(
                                secInfo.currentSection
                              )}`}
                              title={
                                secInfo.source === 'tournament'
                                  ? `Section ${secInfo.currentSection} (maintien au prochain tournoi)`
                                  : `Section ${secInfo.currentSection} (1er tournoi)`
                              }
                            >
                              {secInfo.currentSection}
                            </span>
                          ) : (
                            <div
                              className="inline-flex items-center gap-1"
                              title={`Section ${secInfo.currentSection} au dernier tournoi → ${
                                secInfo.movement === 'up' ? 'monte' : 'descend'
                              } en Section ${secInfo.projectedSection} au prochain tournoi`}
                            >
                              <span
                                className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-md border px-1 text-[11px] font-bold opacity-75 ${sectionPillColor(
                                  secInfo.currentSection
                                )}`}
                              >
                                {secInfo.currentSection}
                              </span>
                              <ArrowRight className="h-3 w-3 text-slate-400" />
                              <span
                                className={`inline-flex h-6 items-center gap-0.5 rounded-md border px-1.5 text-xs font-extrabold ${
                                  secInfo.movement === 'up'
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                                }`}
                              >
                                {secInfo.movement === 'up' ? '↑' : '↓'}
                                {secInfo.projectedSection}
                              </span>
                            </div>
                          )
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                    )}
                    <td className="py-3 px-2 text-center tabular-nums text-slate-700">
                      {row.gamesPlayed}
                    </td>
                    <td className="py-3 px-2 text-center tabular-nums font-semibold text-emerald-700">
                      {row.setsWon}
                    </td>
                    <td className="py-3 px-2 text-center tabular-nums text-slate-600">
                      {row.setsLost}
                    </td>
                    <td className="py-3 px-2 text-center tabular-nums text-xs text-slate-600">
                      {formatRatio(row.setsRatio)}
                    </td>
                    <td className="py-3 px-2 text-center tabular-nums text-slate-700">
                      {row.pointsFor}
                    </td>
                    <td className="py-3 px-2 text-center tabular-nums text-slate-600">
                      {row.pointsAgainst}
                    </td>
                    <td className="py-3 px-2 text-center tabular-nums text-xs text-slate-600">
                      {formatRatio(row.pointsRatio)}
                    </td>
                    <td className="py-3 px-2 text-center tabular-nums text-slate-700">
                      {row.ethics}
                    </td>
                    <td className="py-3 px-2 text-center tabular-nums font-semibold text-slate-800">
                      {row.rankingPoints}
                    </td>
                    <td className="py-3 pl-2 pr-4 text-center">
                      <span className="inline-flex min-w-[2.2rem] justify-center rounded-lg bg-ink px-2 py-1 text-xs font-extrabold tabular-nums text-white">
                        {row.totalPoints}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-right">
                      {teamObj && (
                        <button
                          onClick={() => onSelectTeam(teamObj.id)}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
                            isFollowed
                              ? 'bg-amber-100 text-amber-600'
                              : 'text-slate-300 hover:bg-slate-100 hover:text-amber-500'
                          }`}
                          title={isFollowed ? 'Équipe suivie' : 'Suivre cette équipe'}
                        >
                          <Star className={`h-4 w-4 ${isFollowed ? 'fill-current' : ''}`} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
