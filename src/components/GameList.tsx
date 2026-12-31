import type { ReactNode } from 'react';
import type { ResolvedTeam, SectionTeamStanding, TournamentSectionResult } from '../../shared/types.js';
import { useI18n } from '../i18n.js';
import { findTeamByIdOrName } from '../utils.js';
import { TeamBadge } from './TeamBadge.js';
import { TeamLink } from './TeamLink.js';

export function MyTeamFilter({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const ui = useI18n();
  return (
    <label className="touch-target inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-slate-300"
      />
      {ui.onlyMine}
    </label>
  );
}

/** A team's games in a tournament, played or to come, one row each. */
export function GameList({ children }: { children: ReactNode }) {
  return <ol className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80">{children}</ol>;
}

interface GameRowProps {
  /** Key fact of the game, in a fixed-width column: its time, or its result. */
  lead: ReactNode;
  leadDetail?: ReactNode;
  /** Color of the lead column, the result's for a played game. */
  tone?: string;
  children: ReactNode;
  trailing?: ReactNode;
  /** On narrow screens, puts the trailing details under the game rather than beside it. */
  wrapTrailing?: boolean;
}

export function GameRow({ lead, leadDetail, tone, children, trailing, wrapTrailing }: GameRowProps) {
  return (
    <li
      className={`items-center gap-x-3 px-3.5 py-2.5 ${
        wrapTrailing
          ? 'grid grid-cols-[4.75rem_minmax(0,1fr)] gap-y-1 sm:grid-cols-[4.75rem_minmax(0,1fr)_auto]'
          : 'flex'
      }`}
    >
      <div className={`w-[4.75rem] shrink-0 ${wrapTrailing ? 'row-span-2 sm:row-span-1' : ''}`}>
        <div className={`text-sm font-extrabold tabular-nums ${tone ?? 'text-slate-900'}`}>{lead}</div>
        {leadDetail && (
          <div className={`truncate text-[11px] ${tone ? `font-semibold ${tone}` : 'text-slate-500'}`}>{leadDetail}</div>
        )}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
      {trailing && wrapTrailing ? (
        <div className="col-start-2 sm:col-start-3 sm:row-start-1">{trailing}</div>
      ) : (
        trailing
      )}
    </li>
  );
}

/** The opponent of a game: a swatch of its colors and its linked name. */
export function Opponent({ name, team }: { name: string; team?: ResolvedTeam }) {
  const ui = useI18n();
  return (
    <div className="flex min-w-0 items-start gap-2">
      <span className="shrink-0 text-xs leading-5 text-slate-500 max-[399px]:sr-only">{ui.against}</span>
      <span className="flex h-5 shrink-0 items-center">
        <TeamBadge name={name} primaryColor={team?.primaryColor} secondaryColor={team?.secondaryColor} size="xs" />
      </span>
      <div className="min-w-0">
        <div className="line-clamp-2 text-sm font-bold text-slate-900">
          <TeamLink team={team}>{name}</TeamLink>
        </div>
        {team?.secondaryName && <div className="truncate text-[11px] text-slate-500">{team.secondaryName}</div>}
      </div>
    </div>
  );
}

/** A game named by its stake rather than its opponent: a final. */
export function GameTitle({ title, detail }: { title: ReactNode; detail?: ReactNode }) {
  return (
    <>
      <div className="text-sm font-bold text-slate-800">{title}</div>
      {detail && <div className="text-[11px] text-slate-500">{detail}</div>}
    </>
  );
}

interface PlayedGamesProps {
  team: ResolvedTeam;
  /** Teams of the division, to name and link the opponents. */
  teams: ResolvedTeam[];
  section: TournamentSectionResult;
  /** The team's row in the section's results sheet. */
  row: SectionTeamStanding;
}

/** A team's games in its section of a played tournament: the preliminary round, then its final. */
export function PlayedGames({ team, teams, section, row }: PlayedGamesProps) {
  const ui = useI18n();
  const findTeam = (id: string | undefined, name: string) => findTeamByIdOrName(teams, team.divisionId, id, name);
  // Opponents named in the results sheet, displayed according to the name order preference when
  // the team is known.
  const opponentOf = (id: string | undefined, rawName: string) => {
    const opponent = findTeam(id, rawName);
    return { name: opponent?.displayName ?? rawName, team: opponent };
  };
  const matches = section.matches.filter(
    (m) => m.teamAId === team.id || m.teamBId === team.id || m.teamASlot === row.slot || m.teamBSlot === row.slot
  );
  const final = section.finals.find(
    (f) => findTeam(f.teamAId, f.teamAName)?.id === team.id || findTeam(f.teamBId, f.teamBName)?.id === team.id
  );
  return (
    <GameList>
      {matches.map((m) => {
        const isA = m.teamAId === team.id || m.teamASlot === row.slot;
        const opponent = isA ? opponentOf(m.teamBId, m.teamBName) : opponentOf(m.teamAId, m.teamAName);
        return (
          <PlayedGame key={m.id} sets={m.sets.map((s) => (isA ? [s.a, s.b] : [s.b, s.a]))}>
            <Opponent name={opponent.name} team={opponent.team} />
          </PlayedGame>
        );
      })}
      {final && (() => {
        const isA = findTeam(final.teamAId, final.teamAName)?.id === team.id;
        const opponent = isA ? opponentOf(final.teamBId, final.teamBName) : opponentOf(final.teamAId, final.teamAName);
        return (
          <PlayedGame
            sets={final.sets.map((s) => (isA ? [s.a, s.b] : [s.b, s.a]))}
            won={final.winnerSide && final.winnerSide === (isA ? 'A' : 'B')}
          >
            <GameTitle
              title={ui.finalLabel(final.label)}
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
  );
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
