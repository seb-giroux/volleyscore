import { useId, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Info,
  MapPin,
  Trophy,
} from 'lucide-react';
import type { Division, School, TournamentResult } from '../../shared/types.js';
import { handleLinkClick } from '../router.js';
import {
  buildGoogleMapsUrl,
  daysUntil,
  formatSchoolAddress,
  getTodayIso,
} from '../utils.js';

interface ScheduleViewProps {
  division: Division;
  schools: School[];
  tournaments: TournamentResult[];
  /** Link to the results of the tournament held on the given date */
  resultsHref: (tournamentDate: string) => string;
}

export function ScheduleView({
  division,
  schools,
  tournaments,
  resultsHref,
}: ScheduleViewProps) {
  const schoolMap = new Map(schools.map((s) => [s.id, s]));
  const today = getTodayIso();
  const panelIdPrefix = useId();
  // Expanded state chosen by the user; otherwise past tournaments are collapsed
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});

  const nextDate = [...division.schedule]
    .filter((ev) => ev.date && ev.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0]?.date;

  const sectionKeys = Object.keys(division.initialSections).sort();

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Main Schedule Timeline */}
      <div className="space-y-4 lg:col-span-2">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Horaire des tournois — {division.name}
          </h2>
          <p className="text-sm text-slate-600">
            Dates, sections et écoles hôtes pour toute la saison
          </p>
        </div>

        {division.schedule.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-surface p-10 text-center text-sm text-slate-500">
            Aucun tournoi programmé pour cette catégorie. Importez le calendrier maître dans Admin.
          </div>
        ) : (
          <div className="space-y-3">
            {division.schedule.map((ev, idx) => {
              const isPast = Boolean(ev.date && ev.date < today);
              const isNext = Boolean(ev.date && ev.date === nextDate);
              const days = daysUntil(ev.date);
              const matchingResult = tournaments.find((t) => t.date === ev.date);
              const expanded = expandedOverrides[ev.id] ?? !isPast;
              const panelId = `${panelIdPrefix}-${idx}`;
              const toggle = () =>
                setExpandedOverrides((prev) => ({ ...prev, [ev.id]: !expanded }));

              return (
                <article
                  key={ev.id}
                  className={`rounded-3xl border shadow-sm transition ${
                    ev.isCRS
                      ? 'border-amber-300 bg-gradient-to-br from-amber-50/80 to-surface'
                      : isNext
                        ? 'border-sky-400 bg-surface ring-2 ring-sky-100'
                        : isPast
                          ? 'border-slate-200/70 bg-slate-50/70'
                          : 'border-slate-200/80 bg-surface'
                  }`}
                >
                  {/* The whole header toggles the card, except its own button and links */}
                  <div
                    onClick={(e) => {
                      if (!(e.target as Element).closest('a, button')) toggle();
                    }}
                    className="group flex cursor-pointer items-center gap-3 p-5"
                  >
                    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={toggle}
                        aria-expanded={expanded}
                        aria-controls={panelId}
                        className="flex min-w-0 items-center gap-2.5 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                      >
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                            ev.isCRS
                              ? 'bg-amber-500 text-white'
                              : isNext
                                ? 'bg-sky-600 text-white'
                                : isPast
                                  ? 'bg-slate-200 text-slate-600'
                                  : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {ev.isCRS ? (
                            <Trophy className="h-5 w-5" />
                          ) : (
                            <Calendar className="h-5 w-5" />
                          )}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-extrabold text-slate-900">
                              {ev.dateLabel}
                            </h3>
                            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                              {ev.isCRS ? 'CRS — Finale régionale' : `Tournoi #${ev.tournamentNumber}`}
                            </span>
                          </div>
                          {ev.notes && <p className="text-xs text-slate-600">{ev.notes}</p>}
                        </div>
                      </button>

                      <div className="flex items-center gap-2">
                        {isNext && (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-800">
                            <Clock className="h-3.5 w-3.5" />
                            {days !== null && days > 0 ? `Prochain (dans ${days} j)` : 'Prochain'}
                          </span>
                        )}
                        {isPast && !matchingResult && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Terminé
                          </span>
                        )}
                        {matchingResult && (
                          <a
                            href={resultsHref(matchingResult.date)}
                            onClick={(e) => handleLinkClick(e, resultsHref(matchingResult.date))}
                            className="touch-target inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-200"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Voir les résultats
                          </a>
                        )}
                      </div>
                    </div>
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-5 w-5 shrink-0 text-slate-400 transition-transform group-hover:text-slate-600 ${
                        expanded ? 'rotate-180' : ''
                      }`}
                    />
                  </div>

                  {/* Host Venues */}
                  {expanded && (
                    <div id={panelId} className="-mt-1 grid gap-2.5 px-5 pb-5 sm:grid-cols-2">
                      {ev.venues.map((v, vIdx) => {
                        const hostSchool = v.hostSchoolId ? schoolMap.get(v.hostSchoolId) : undefined;
                        const isTbd = /confirmer/i.test(v.hostName);
                        return (
                          <div
                            key={vIdx}
                            className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200/80 bg-surface/90 p-3.5"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                                  {v.sectionsLabel}
                                </span>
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
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Sidebar: Format & 1st Tournament Sections */}
      <aside className="space-y-5">
        <div className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-sky-600" />
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
              Format de saison
            </h3>
          </div>
          <dl className="mt-4 space-y-3 text-xs">
            {[
              ['Nombre d’équipes', division.format.teamCountLabel || `${division.teamCount}`],
              ['Formule de classement', division.format.rankingFormula],
              ['Finale régionale', division.format.regionalFinals],
              ['1er tournoi', division.format.firstTournamentRule],
              ['Semage 1er tournoi', division.format.firstTournamentSeeding],
              ['Semage 2e tournoi', division.format.secondTournamentSeeding],
              ['Semage saison', division.format.seasonSeeding],
            ]
              .filter(([, val]) => Boolean(val))
              .map(([label, val]) => (
                <div key={label} className="border-b border-slate-100 pb-2.5 last:border-0 last:pb-0">
                  <dt className="font-semibold text-slate-500">{label}</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{val}</dd>
                </div>
              ))}
          </dl>
        </div>

        {sectionKeys.length > 0 && (
          <div className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
              Sections initiales (1er tournoi)
            </h3>
            <div className="mt-4 space-y-3">
              {sectionKeys.map((letter) => (
                <div key={letter} className="rounded-2xl bg-slate-50 p-3 border border-slate-200/60">
                  <div className="text-xs font-extrabold uppercase text-sky-800">
                    Section {letter}
                  </div>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                    {division.initialSections[letter].map((tName, i) => (
                      <li key={i} className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                        <span>{tName}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
