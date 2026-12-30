import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { AppDataBundle, TournamentSchedule } from '../../shared/types.js';
import { matchSchool, matchTeamInDivision } from '../../shared/normalize.js';
import { formatGameTime } from './TournamentScheduleView.js';

/**
 * Read-only review of a parsed tournament schedule: the teams are linked to the existing teams of
 * the division when saved (never created), so the unrecognised names are flagged here.
 */
export function ScheduleReview({ schedule, data }: { schedule: TournamentSchedule; data: AppDataBundle }) {
  const division = data.divisions.find((d) => d.id === schedule.divisionId);
  const event = division?.schedule.find((ev) => ev.date === schedule.date);
  const tournamentNumber = schedule.tournamentNumber ?? event?.tournamentNumber;
  const gameCount = schedule.venues.reduce((n, v) => n + v.games.length, 0);
  const unmatched = schedule.venues.flatMap((v) =>
    v.sections.flatMap((s) =>
      s.teams.filter((t) => !matchTeamInDivision(t.teamName, schedule.divisionId, data.teams, data.schools))
    )
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 text-sm sm:grid-cols-3">
        {[
          ['Catégorie', schedule.divisionName],
          ['Date', schedule.dateLabel || schedule.date || '—'],
          ['Tournoi', tournamentNumber ? `#${tournamentNumber} · ${gameCount} matchs` : `${gameCount} matchs`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
            <div className="text-xs font-semibold text-slate-500">{label}</div>
            <div className="font-bold text-slate-900">{value}</div>
          </div>
        ))}
      </div>

      {!schedule.date ? (
        <p className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Date du tournoi introuvable dans le PDF : l’horaire ne peut pas être sauvegardé.
        </p>
      ) : !division ? (
        <p className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Catégorie absente : importez d’abord le calendrier maître de la saison.
        </p>
      ) : (
        !event && (
          <p className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Aucun tournoi de {division.name} le {schedule.dateLabel || schedule.date} dans le calendrier maître.
          </p>
        )
      )}
      {division && unmatched.length > 0 && (
        <p className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <span className="font-bold">
              {unmatched.length} équipe{unmatched.length > 1 ? 's' : ''} non reconnue
              {unmatched.length > 1 ? 's' : ''} :
            </span>{' '}
            l’horaire les affichera sous leur nom du PDF. Fusionnez ou renommez les équipes au besoin.
          </span>
        </p>
      )}

      {schedule.venues.map((venue) => {
        const school = matchSchool(venue.venueName, data.schools);
        const bestOfThree = venue.games.filter((g) => g.bestOfThree).length;
        return (
          <div key={venue.venueName} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="font-extrabold text-slate-900">
                {venue.venueName}
                <span className="ml-2 text-xs font-semibold text-slate-500">
                  {venue.games.length} matchs
                  {bestOfThree > 0 && ` · ${bestOfThree} en 2 de 3`}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold ${school ? 'text-emerald-700' : 'text-amber-700'}`}
              >
                {school ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                {school ? school.name : 'École non reconnue'}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {venue.sections.map((section) => (
                <div key={section.name} className="rounded-xl border border-slate-200 bg-surface p-2.5 text-xs">
                  <div className="font-extrabold uppercase text-sky-800">Section {section.name}</div>
                  <ul className="mt-1.5 space-y-1">
                    {section.teams.map((t) => (
                      <li key={t.seed} className="flex items-center gap-1.5">
                        <span className="w-6 shrink-0 font-bold text-slate-400">{t.seed}</span>
                        <span className="min-w-0 flex-1 truncate font-semibold text-slate-800">{t.teamName}</span>
                        {unmatched.includes(t) && (
                          <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            non reconnue
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <details className="rounded-xl border border-slate-200 bg-surface text-xs">
              <summary className="cursor-pointer px-3 py-2 font-semibold text-slate-700">
                Matchs ({venue.games.length})
              </summary>
              <div className="overflow-x-auto border-t border-slate-100">
                <table className="w-full min-w-[480px] text-left">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-1.5">#</th>
                      <th className="px-3 py-1.5">Heure</th>
                      <th className="px-3 py-1.5">Terrain</th>
                      <th className="px-3 py-1.5">Section</th>
                      <th className="px-3 py-1.5">Match</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {venue.games.map((g, idx) => (
                      <tr key={`${g.number ?? idx}-${g.time}-${g.court ?? ''}`}>
                        <td className="px-3 py-1.5 text-slate-500">{g.number ?? '—'}</td>
                        <td className="px-3 py-1.5 font-semibold text-slate-900">{formatGameTime(g.time)}</td>
                        <td className="px-3 py-1.5 text-slate-700">{g.court ?? '—'}</td>
                        <td className="px-3 py-1.5 text-slate-700">{g.section}</td>
                        <td className="px-3 py-1.5 text-slate-900">
                          {g.sideA} – {g.sideB}
                          {g.placement && <span className="ml-2 text-amber-700">classement</span>}
                          {g.bestOfThree && <span className="ml-2 font-bold text-amber-700">2 de 3</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            {venue.notes.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600">
                {[...new Set(venue.notes)].map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
