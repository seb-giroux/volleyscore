import { useId } from 'react';
import { ArrowRight, CalendarDays, GraduationCap, MapPin, Trophy, X } from 'lucide-react';
import type { Division, DivisionStandings, ResolvedTeam, School, TournamentResult } from '../../shared/types.js';
import { useI18n } from '../i18n.js';
import { buildHref, handleLinkClick } from '../router.js';
import { findTeamByIdOrName, findTeamResult, tournamentVenues } from '../utils.js';
import { TeamBadge } from './TeamBadge.js';

interface TeamPreviewDialogProps {
  team: ResolvedTeam;
  division: Division;
  teams: ResolvedTeam[];
  schools: Map<string, School>;
  standings?: DivisionStandings;
  tournaments: TournamentResult[];
  onDismiss: () => void;
}

function showDialog(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  dialog.showModal();
  return () => dialog.close();
}

export function TeamPreviewDialog({
  team, division, teams, schools, standings, tournaments, onDismiss,
}: TeamPreviewDialogProps) {
  const ui = useI18n();
  const titleId = useId();
  const href = buildHref('dashboard', division.id, team.id);
  const school = team.schoolId ? schools.get(team.schoolId) : undefined;
  const isTeam = (id: string | undefined, name: string) =>
    findTeamByIdOrName(teams, division.id, id, name)?.id === team.id;
  const standing = standings?.rows.find((r) => isTeam(r.teamId, r.teamName));

  const latest = findTeamResult(tournaments, isTeam);
  const venue = latest && tournamentVenues(latest.tournament, schools).find(
    (v) => v.sections.includes(latest.section.sectionName)
  );

  return (
    <dialog
      ref={showDialog}
      aria-labelledby={titleId}
      onCancel={onDismiss}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onDismiss();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100%-2rem))] overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-surface text-slate-900 shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm"
    >
      <div>
        <div
          className="h-2"
          style={{ background: `linear-gradient(90deg, ${team.primaryColor} 72%, ${team.secondaryColor} 72%)` }}
        />
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <TeamBadge
              name={team.displayName}
              primaryColor={team.primaryColor}
              secondaryColor={team.secondaryColor}
              size="lg"
            />
            <div className="min-w-0 flex-1 break-words">
              <p className="text-xs font-semibold text-slate-500">{ui.division(division.name)}</p>
              <h2 id={titleId} className="text-xl font-extrabold tracking-tight sm:text-2xl">{team.displayName}</h2>
              {team.secondaryName && team.secondaryName !== school?.name && (
                <p className="text-sm font-semibold text-slate-700">{team.secondaryName}</p>
              )}
            </div>
            <button
              type="button"
              aria-label={ui.close}
              onClick={onDismiss}
              className="touch-target rounded-full bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <GraduationCap className="h-4 w-4 shrink-0" />
            {school ? [school.name, school.city].filter(Boolean).join(' · ') : ui.noSchool}
          </p>

          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
              <h3 className="font-bold">{ui.overall}</h3>
              {standings?.label && <span className="text-xs text-slate-500">{ui.afterTournament(standings.label)}</span>}
            </div>
            {standing && standings ? (
              <dl className="mt-3 grid grid-cols-3 divide-x divide-slate-200 text-center text-xs font-medium text-slate-600">
                <div>
                  <dt>{ui.rank}</dt>
                  <dd className="mt-1 text-lg font-extrabold tabular-nums text-slate-900">
                    {ui.ordinal(standing.rank)} <span className="text-xs font-medium text-slate-500">/ {standings.rows.length}</span>
                  </dd>
                </div>
                <div>
                  <dt>{ui.setRecord}</dt>
                  <dd className="mt-1 text-lg font-extrabold tabular-nums text-slate-900">{standing.setsWon}–{standing.setsLost}</dd>
                </div>
                <div>
                  <dt title={ui.rankingPoints}>{ui.rankingAbbr}</dt>
                  <dd className="mt-1 text-lg font-extrabold tabular-nums text-slate-900">{standing.rankingPoints}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-2 text-sm text-slate-600">{ui.teamUnranked}</p>
            )}
          </section>

          <section className="space-y-2 text-sm text-slate-700">
            <h3 className="text-base font-bold text-slate-900">{ui.lastTournament}</h3>
            {latest ? (
              <>
                <p className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 shrink-0 text-slate-500" />
                  {ui.date(latest.tournament)}
                </p>
                {venue && (
                  <p className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0 text-slate-500" />
                    {[venue.school?.name ?? venue.name, venue.school?.city].filter(Boolean).join(' · ')}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="rounded-md bg-ink px-2 py-1 text-xs font-bold text-white">
                    {ui.section} {latest.section.sectionName}
                  </span>
                  {latest.place !== undefined && (
                    <span className="inline-flex items-center gap-1.5 font-bold" title={ui.finalPlaceTitle(latest.section.sectionName)}>
                      <Trophy className="h-4 w-4 text-amber-600" />
                      {ui.finalPlace(ui.ordinal(latest.place, true))}
                    </span>
                  )}
                  {latest.row.rank > 0 && latest.row.rank !== latest.place && (
                    <span className="text-xs text-slate-500">{ui.afterPrelims(ui.ordinal(latest.row.rank))}</span>
                  )}
                </div>
              </>
            ) : (
              <p>{ui.noTeamResults}</p>
            )}
          </section>

          <a
            href={href}
            onClick={(e) => {
              handleLinkClick(e, href);
              if (e.defaultPrevented) onDismiss();
            }}
            className="flex items-center justify-center gap-2 rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white"
          >
            {ui.viewTeamPage}
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </div>
    </dialog>
  );
}
