import {
  ArrowRight,
  Calendar,
  MapPin,
  Medal,
  Shield,
  TrendingUp,
  Trophy,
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
  buildGoogleMapsUrl,
  computeTeamSections,
  daysUntil,
  findNextTournament,
  findTeamByIdOrName,
  formatRatio,
  formatSchoolAddress,
  getQualificationCutoff,
  hexToRgba,
  schoolForSharedNickname,
  textColorOn,
  tournamentVenues,
  venueCity,
  venueSectionLetters,
} from '../utils.js';
import { TeamBadge } from './TeamBadge.js';
import { confirmSection, findScheduleSpot, MySchedule } from './TournamentScheduleView.js';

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
  const standingRow = standings?.rows.find(
    (r) =>
      r.teamId === team.id ||
      r.teamName.toLowerCase() === team.name.toLowerCase() ||
      team.aliases.some((a) => a.toLowerCase() === r.teamName.toLowerCase())
  );

  const cutoff = getQualificationCutoff(division.format.regionalFinals);
  const isQualified = standingRow ? standingRow.rank <= cutoff : false;
  const nextTournament = findNextTournament(division.schedule);
  const daysToNext = nextTournament ? daysUntil(nextTournament.date) : null;
  const nextSchedule = nextTournament && schedules.find((s) => s.date === nextTournament.date);
  const nextSpot = nextSchedule ? findScheduleSpot(nextSchedule, team) : undefined;
  // The published schedule of the next tournament confirms (or corrects) the projected section
  const projectedInfo = computeTeamSections(division, teams, tournaments).get(team.id);
  const sectionInfo = nextSpot ? confirmSection(projectedInfo, nextSpot.section.name) : projectedInfo;

  // Find latest tournament where this team played
  const latestTournament = tournaments[0];
  const latestSection = latestTournament?.sections.find((sec) =>
    sec.teams.some(
      (t) =>
        t.teamId === team.id ||
        t.teamName.toLowerCase() === team.name.toLowerCase() ||
        team.aliases.some((a) => a.toLowerCase() === t.teamName.toLowerCase())
    )
  );
  const latestTeamRow = latestSection?.teams.find(
    (t) =>
      t.teamId === team.id ||
      t.teamName.toLowerCase() === team.name.toLowerCase() ||
      team.aliases.some((a) => a.toLowerCase() === t.teamName.toLowerCase())
  );
  const latestMatches =
    latestSection?.matches.filter(
      (m) => m.teamAId === team.id || m.teamBId === team.id || m.teamASlot === latestTeamRow?.slot || m.teamBSlot === latestTeamRow?.slot
    ) ?? [];
  const latestFinal = latestSection?.finals.find(
    (f) =>
      f.teamAId === team.id ||
      f.teamBId === team.id ||
      f.teamAName.toLowerCase() === team.name.toLowerCase() ||
      f.teamBName.toLowerCase() === team.name.toLowerCase()
  );

  const schoolMap = new Map(schools.map((s) => [s.id, s]));
  const latestVenue =
    latestTournament &&
    tournamentVenues(latestTournament, schoolMap).find(
      (v) => !latestSection || v.sections.includes(latestSection.sectionName)
    );
  // The hero card ignores the name order preference: always team name, then school (surnom).
  const heroName = team.overrideName || team.nickname || team.name;
  // Names from the PDF, displayed according to the name order preference when the team is known.
  const teamLabel = (id: string | undefined, rawName: string) => {
    const matchTeam = findTeamByIdOrName(teams, division.id, id, rawName);
    if (!matchTeam) return rawName;
    const schoolName = schoolForSharedNickname(matchTeam, teams);
    return schoolName ? `${matchTeam.displayName} (${schoolName})` : matchTeam.displayName;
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
                    {division.name}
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
                        ? `Section ${sectionInfo.currentSection}`
                        : `Section ${sectionInfo.currentSection} → ${
                            sectionInfo.movement === 'up' ? '↑' : '↓'
                          } Section ${sectionInfo.projectedSection}`}
                    </span>
                  )}
                  {school?.nickname && heroName !== school.nickname && (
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
                  {school?.name ?? 'École non associée'}
                  {school?.shortName && school.shortName !== heroName && ` (${school.shortName})`}
                </p>
              </div>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/80 bg-surface/90 p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Classement</span>
                <Trophy className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold tabular-nums text-slate-900">
                  {standingRow ? `${standingRow.rank}e` : '—'}
                </span>
                <span className="text-sm text-slate-500">
                  / {standings?.rows.length || division.teamCount}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {standings?.label || 'Classement non importé'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-surface/90 p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Fiche sets</span>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold tabular-nums text-slate-900">
                  {standingRow ? `${standingRow.setsWon}-${standingRow.setsLost}` : '—'}
                </span>
              </div>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                {standingRow
                  ? `PP/PC : ${formatRatio(standingRow.pointsRatio)}`
                  : 'Aucune manche compilée'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-surface/90 p-4 max-sm:col-span-2">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Finale régionale</span>
                <Medal className="h-4 w-4 text-indigo-600" />
              </div>
              <div className="mt-2">
                {standingRow ? (
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${
                      isQualified
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isQualified ? `Qualifiée (Top ${cutoff})` : `Hors Top ${cutoff}`}
                  </span>
                ) : (
                  <span className="text-2xl font-bold text-slate-400">—</span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {division.format.regionalFinals || `${cutoff} premières équipes`}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Detail Grid: Latest Results + Next Tournament */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Latest Tournament Recap */}
        <section className="flex min-w-0 flex-col justify-between rounded-3xl border border-slate-200/80 bg-surface p-6 shadow-sm">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Trophy className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Dernier tournoi disputé
                  </h3>
                  <p className="text-xs text-slate-500">
                    {latestTournament
                      ? `${latestTournament.dateLabel} — ${latestVenue ? venueCity(latestVenue) : latestTournament.venueName}`
                      : 'Aucun résultat importé'}
                  </p>
                </div>
              </div>
              {latestSection && (
                <span className="shrink-0 whitespace-nowrap rounded-full bg-ink px-3 py-1 text-xs font-bold text-white">
                  Section {latestSection.sectionName}
                </span>
              )}
            </div>

            {latestTournament && latestSection && latestTeamRow ? (
              <div className="mt-5 space-y-4">
                {/* Summary bar */}
                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-center border border-slate-200/70">
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-500">
                      Rang prélim.
                    </div>
                    <div className="text-base font-extrabold text-slate-900 min-[360px]:text-lg sm:text-xl">
                      {latestTeamRow.rank}e
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-500">
                      Sets (G-P)
                    </div>
                    <div className="whitespace-nowrap text-base font-extrabold tabular-nums text-slate-900 min-[360px]:text-lg sm:text-xl">
                      {latestTeamRow.setsWon}-{latestTeamRow.setsLost}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-500">
                      Points (P/C)
                    </div>
                    <div className="whitespace-nowrap text-base font-extrabold tabular-nums text-slate-900 min-[360px]:text-lg sm:text-xl">
                      {latestTeamRow.pointsFor}-{latestTeamRow.pointsAgainst}
                    </div>
                  </div>
                </div>

                {/* Final match */}
                {latestFinal && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5">
                    <div className="flex items-center justify-between text-xs font-bold text-amber-900">
                      <span>{latestFinal.label}</span>
                      <span>
                        {(latestFinal.winnerSide === 'A' &&
                          (latestFinal.teamAId === team.id ||
                            latestFinal.teamAName.toLowerCase() === team.name.toLowerCase())) ||
                        (latestFinal.winnerSide === 'B' &&
                          (latestFinal.teamBId === team.id ||
                            latestFinal.teamBName.toLowerCase() === team.name.toLowerCase()))
                          ? 'Victoire'
                          : 'Défaite'}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 font-semibold text-slate-900">
                        {teamLabel(latestFinal.teamAId, latestFinal.teamAName)} vs{' '}
                        {teamLabel(latestFinal.teamBId, latestFinal.teamBName)}
                      </span>
                      <span className="shrink-0 whitespace-nowrap font-mono text-xs font-bold text-slate-800">
                        {latestFinal.sets.map((s) => `${s.a}-${s.b}`).join(' · ')}
                      </span>
                    </div>
                  </div>
                )}

                {/* Preliminary matches */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Matchs préliminaires
                  </div>
                  {latestMatches.map((m) => {
                    const isA = m.teamAId === team.id || m.teamASlot === latestTeamRow.slot;
                    const opponent = isA
                      ? teamLabel(m.teamBId, m.teamBName)
                      : teamLabel(m.teamAId, m.teamAName);
                    const scores = m.sets.map((s) => (isA ? `${s.a}-${s.b}` : `${s.b}-${s.a}`));
                    const wonSets = m.sets.filter((s) => (isA ? s.a > s.b : s.b > s.a)).length;
                    const lostSets = m.sets.length - wonSets;
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200/70 px-3.5 py-2.5 text-sm"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              wonSets > lostSets
                                ? 'bg-emerald-500'
                                : wonSets === lostSets
                                  ? 'bg-amber-400'
                                  : 'bg-rose-400'
                            }`}
                          />
                          <span className="truncate font-medium text-slate-800">
                            vs {opponent}
                          </span>
                        </div>
                        <span className="ml-2 shrink-0 font-mono text-xs font-semibold text-slate-700">
                          {scores.join(' / ')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                {latestTournament
                  ? "Votre équipe n'apparaît pas dans la feuille du dernier tournoi importé. Vérifiez les alias dans la section Admin."
                  : 'Aucun fichier PDF de résultats importé pour cette catégorie.'}
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5">
            <button
              onClick={() => onNavigate('tournaments', latestTournament?.date)}
              className="touch-target inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 hover:text-sky-900"
            >
              Feuille complète du tournoi
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              onClick={() => onNavigate('standings')}
              className="touch-target inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 hover:text-sky-900"
            >
              Classement complet
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Next Tournament */}
        <section className="flex min-w-0 flex-col justify-between rounded-3xl border border-slate-200/80 bg-surface p-6 shadow-sm">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                  <Calendar className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Prochain tournoi à l'horaire
                  </h3>
                  <p className="text-xs text-slate-500">{division.name}</p>
                </div>
              </div>
              {daysToNext !== null && (
                <span className="shrink-0 whitespace-nowrap rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-800">
                  {daysToNext === 0
                    ? "Aujourd'hui !"
                    : daysToNext === 1
                      ? 'Demain'
                      : `Dans ${daysToNext} jours`}
                </span>
              )}
            </div>

            {nextTournament ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-lg font-extrabold text-slate-900">
                      {nextTournament.dateLabel}
                    </span>
                    <span className="whitespace-nowrap rounded-lg bg-surface px-2.5 py-1 text-xs font-semibold text-slate-700 border border-slate-200">
                      {nextTournament.isCRS
                        ? 'Finale régionale (CRS)'
                        : `Tournoi #${nextTournament.tournamentNumber ?? ''}`}
                    </span>
                  </div>
                  {nextTournament.notes && (
                    <p className="mt-1.5 text-xs text-slate-600">{nextTournament.notes}</p>
                  )}
                  {sectionInfo?.projectedSection && !nextTournament.isCRS && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1 text-xs font-semibold text-slate-700 border border-slate-200">
                      <span>{nextSpot ? 'Section confirmée :' : 'Section projetée :'}</span>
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
                    </div>
                  )}
                </div>

                {nextSpot ? (
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Mon horaire
                    </div>
                    <MySchedule
                      spot={nextSpot}
                      team={team}
                      divisionId={division.id}
                      teams={teams}
                      schools={schools}
                    />
                  </div>
                ) : (
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Écoles hôtes prévues
                  </div>
                  {nextTournament.venues.map((v, idx) => {
                    const hostSchool = v.hostSchoolId ? schoolMap.get(v.hostSchoolId) : undefined;
                    const isTeamVenue =
                      !nextTournament.isCRS &&
                      !!sectionInfo?.projectedSection &&
                      venueSectionLetters(v.sectionsLabel).includes(sectionInfo.projectedSection);
                    return (
                      <div
                        key={idx}
                        className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                        style={
                          isTeamVenue
                            ? {
                                borderColor: hexToRgba(team.primaryColor, 0.45),
                                backgroundColor: hexToRgba(team.primaryColor, 0.04),
                              }
                            : undefined
                        }
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="shrink-0 whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                              {v.sectionsLabel}
                            </span>
                            {isTeamVenue && (
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                                style={{
                                  backgroundColor: team.primaryColor,
                                  color: textColorOn(team.primaryColor),
                                }}
                                title={`Selon la section projetée de l'équipe (Section ${sectionInfo?.projectedSection})`}
                              >
                                Mon équipe
                              </span>
                            )}
                            <span className="font-bold text-slate-900">
                              {hostSchool?.name || v.hostName}
                            </span>
                          </div>
                          {hostSchool && (
                            <p className="mt-1 text-xs text-slate-600">
                              {formatSchoolAddress(hostSchool)}
                            </p>
                          )}
                        </div>
                        {v.hostName !== 'À confirmer' && (
                          <a
                            href={buildGoogleMapsUrl(hostSchool, v.hostName)}
                            target="_blank"
                            rel="noreferrer"
                            className="touch-target inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 sm:self-auto transition hover:bg-sky-100"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            Itinéraire
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                Aucun tournoi à venir dans le calendrier pour cette catégorie.
              </div>
            )}
          </div>

          <button
            onClick={() => onNavigate('tournaments', nextTournament?.date || undefined)}
            className="touch-target mt-5 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-sky-700 hover:text-sky-900"
          >
            {nextSchedule ? 'Horaire complet du tournoi' : 'Voir tous les tournois de la saison'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      </div>
    </div>
  );
}
