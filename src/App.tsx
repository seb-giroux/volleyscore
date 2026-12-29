import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Info,
  LayoutDashboard,
  ListOrdered,
  Lock,
  Trophy,
  Volleyball,
  type LucideIcon,
} from 'lucide-react';
import type { AppDataBundle, ResolvedTeam, School } from '../shared/types.js';
import { resolveTeam } from '../shared/normalize.js';
import { fetchAppData } from './api.js';
import { IS_STATIC_SITE } from './site.js';
import { AdminView } from './components/AdminView.js';
import { AboutView } from './components/AboutView.js';
import { DashboardView } from './components/DashboardView.js';
import { ResultsView } from './components/ResultsView.js';
import { ScheduleView } from './components/ScheduleView.js';
import { StandingsView } from './components/StandingsView.js';
import { TeamPicker } from './components/TeamPicker.js';
import { PreferencesMenu } from './components/PreferencesMenu.js';
import { usePreferences } from './preferences.js';
import { accentTextVars, textColorOn } from './utils.js';
import {
  ADMIN_TAB_LABELS,
  buildAdminHref,
  buildHref,
  handleLinkClick,
  isDivisionTab,
  navigate,
  parseRoute,
  teamSlugFor,
  useLocationHref,
  type TabId,
} from './router.js';

const STORAGE_DIV = 'volleyscore_division_id';
const STORAGE_TEAM = 'volleyscore_team_id';
const DEFAULT_DIVISION_ID = 'benjamin-feminin-d3';

// Keeps the active tab visible when the nav scrolls horizontally (narrow or landscape phones).
function scrollIntoViewIfNeeded(el: HTMLElement | null) {
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/**
 * Ref for a horizontal scroller with a hidden scrollbar (see scroll-fade-x in index.css): flags the
 * edges that hide content so they fade out, and lets a mouse wheel scroll it sideways.
 */
function horizontalScroller(el: HTMLElement | null) {
  if (!el) return;
  const update = () => {
    const max = el.scrollWidth - el.clientWidth;
    el.toggleAttribute('data-fade-start', el.scrollLeft > 1);
    el.toggleAttribute('data-fade-end', el.scrollLeft < max - 1);
  };
  const onWheel = (e: WheelEvent) => {
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 0 || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    const atLimit = e.deltaY < 0 ? el.scrollLeft <= 0 : el.scrollLeft >= max - 1;
    if (atLimit) return;
    e.preventDefault();
    el.scrollLeft += e.deltaY;
  };
  const observer = new ResizeObserver(update);
  observer.observe(el);
  el.addEventListener('scroll', update, { passive: true });
  el.addEventListener('wheel', onWheel, { passive: false });
  update();
  return () => {
    observer.disconnect();
    el.removeEventListener('scroll', update);
    el.removeEventListener('wheel', onWheel);
  };
}

const NAV_ITEMS: readonly { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Mon équipe', icon: LayoutDashboard },
  { id: 'standings', label: 'Classement', icon: ListOrdered },
  { id: 'results', label: 'Résultats', icon: Trophy },
  { id: 'schedule', label: 'Horaire', icon: Calendar },
  { id: 'about', label: 'À propos', icon: Info },
  // The admin portal only exists on the local server, never on the published static site
  ...(IS_STATIC_SITE ? [] : [{ id: 'admin' as const, label: 'Admin', icon: Lock }]),
];

export function App() {
  const [data, setData] = useState<AppDataBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [preferences, updatePreferences] = usePreferences();

  const locationHref = useLocationHref();
  const route = useMemo(() => {
    const url = new URL(locationHref, window.location.origin);
    return parseRoute(url.pathname, url.search);
  }, [locationHref]);
  const activeTab = route.tab;

  // Last division/team viewed: used for "/" and while on the admin page
  const [rememberedDivisionId, setRememberedDivisionId] = useState<string>(
    () => localStorage.getItem(STORAGE_DIV) || DEFAULT_DIVISION_ID
  );
  const [rememberedTeamId, setRememberedTeamId] = useState<string>(
    () => localStorage.getItem(STORAGE_TEAM) || ''
  );

  const loadData = useCallback(async () => {
    try {
      const bundle = await fetchAppData();
      setData(bundle);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const schoolMap = useMemo(
    () => new Map((data?.schools ?? []).map((s) => [s.id, s])),
    [data]
  );

  const resolvedTeams: ResolvedTeam[] = useMemo(
    () =>
      data
        ? data.teams.map((t) =>
            resolveTeam(t, t.schoolId ? schoolMap.get(t.schoolId) : undefined, preferences.nameOrder)
          )
        : [],
    [data, schoolMap, preferences.nameOrder]
  );

  const currentDivision = useMemo(() => {
    if (!data) return undefined;
    const byId = (id?: string) => (id ? data.divisions.find((d) => d.id === id) : undefined);
    return (
      byId(route.divisionId) ??
      byId(rememberedDivisionId) ??
      byId(DEFAULT_DIVISION_ID) ??
      data.divisions[0]
    );
  }, [data, route.divisionId, rememberedDivisionId]);

  const divisionTeams = useMemo(
    () =>
      currentDivision
        ? resolvedTeams
            .filter((t) => t.divisionId === currentDivision.id)
            .sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'))
        : [],
    [resolvedTeams, currentDivision]
  );

  const teamsByDivision = useMemo(
    () =>
      (data?.divisions ?? [])
        .map((division) => ({
          division,
          teams: resolvedTeams
            .filter((t) => t.divisionId === division.id)
            .sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr')),
        }))
        .filter((group) => group.teams.length > 0),
    [data, resolvedTeams]
  );

  const followedTeam = useMemo(() => {
    const fromRoute = route.teamSlug
      ? divisionTeams.find(
          (t) => t.id === route.teamSlug || teamSlugFor(t.id, t.divisionId) === route.teamSlug
        )
      : undefined;
    return fromRoute ?? divisionTeams.find((t) => t.id === rememberedTeamId) ?? divisionTeams[0];
  }, [divisionTeams, route.teamSlug, rememberedTeamId]);

  useEffect(() => {
    if (!currentDivision) return;
    localStorage.setItem(STORAGE_DIV, currentDivision.id);
    setRememberedDivisionId(currentDivision.id);
  }, [currentDivision]);

  useEffect(() => {
    if (!followedTeam) return;
    localStorage.setItem(STORAGE_TEAM, followedTeam.id);
    setRememberedTeamId(followedTeam.id);
  }, [followedTeam]);

  // Canonicalize the URL (fill in division/team, fix unknown or invalid paths)
  useEffect(() => {
    if (!data) return;
    let canonical: string | undefined;
    if (activeTab === 'admin') canonical = buildAdminHref(route.adminTab);
    else if (currentDivision) {
      // Drop a ?tournoi= that doesn't match any imported tournament of the division
      const tournamentDate = data.tournaments.some(
        (t) => t.divisionId === currentDivision.id && t.date === route.tournamentDate
      )
        ? route.tournamentDate
        : undefined;
      canonical = buildHref(activeTab, currentDivision.id, followedTeam?.id, tournamentDate);
    }
    if (canonical && canonical !== locationHref) navigate(canonical, { replace: true });
  }, [
    data,
    activeTab,
    route.adminTab,
    route.tournamentDate,
    currentDivision,
    followedTeam,
    locationHref,
  ]);

  useEffect(() => {
    const label =
      activeTab === 'admin'
        ? 'Administration'
        : NAV_ITEMS.find((item) => item.id === activeTab)?.label;
    const scope = isDivisionTab(activeTab)
      ? currentDivision?.name
      : route.adminTab && ADMIN_TAB_LABELS[route.adminTab];
    document.title = `${[label, scope].filter(Boolean).join(' · ')} — VolleyScore`;
  }, [activeTab, route.adminTab, currentDivision?.name]);

  const followedSchool = useMemo(
    () => data?.schools.find((s) => s.id === followedTeam?.schoolId),
    [data, followedTeam]
  );

  const divisionStandingsHistory = useMemo(
    () =>
      data && currentDivision
        ? data.standings
            .filter((s) => s.divisionId === currentDivision.id)
            .sort((a, b) => a.tournamentNumber - b.tournamentNumber)
        : [],
    [data, currentDivision]
  );
  const divisionStandings = divisionStandingsHistory.at(-1);

  const divisionTournaments = useMemo(
    () =>
      data && currentDivision
        ? data.tournaments
            .filter((t) => t.divisionId === currentDivision.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [data, currentDivision]
  );

  const hrefFor = (tab: TabId) => buildHref(tab, currentDivision?.id, followedTeam?.id);
  const goTo = (tab: TabId) => navigate(hrefFor(tab));
  const resultsHref = (tournamentDate: string) =>
    buildHref('results', currentDivision?.id, followedTeam?.id, tournamentDate);

  const handleSelectTeam = (teamId: string) => {
    const divisionId = resolvedTeams.find((t) => t.id === teamId)?.divisionId;
    if (!divisionId) return;
    if (isDivisionTab(activeTab)) {
      // Same division: stay on the same tournament
      const tournamentDate =
        divisionId === currentDivision?.id ? route.tournamentDate : undefined;
      navigate(buildHref(activeTab, divisionId, teamId, tournamentDate));
      return;
    }
    setRememberedDivisionId(divisionId);
    setRememberedTeamId(teamId);
  };

  const accentColor = followedTeam?.primaryColor || '#0369a1';
  const accentText = accentTextVars(accentColor);

  // Live example for the name order option: the followed school if its names differ, else
  // preferably a school with a surnom.
  const schoolLabel = (s: School) => s.shortName || s.name;
  const hasDistinctNames = (s?: School): s is School =>
    Boolean(s?.nickname && s.nickname !== schoolLabel(s));
  const exampleSchool = hasDistinctNames(followedSchool)
    ? followedSchool
    : (data?.schools.find((s) => s.shortName && hasDistinctNames(s)) ??
      data?.schools.find(hasDistinctNames));
  const nameExample = exampleSchool
    ? { team: exampleSchool.nickname!, school: schoolLabel(exampleSchool) }
    : { team: 'Les Harfangs', school: 'Le Triolet' };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <Volleyball className="mx-auto h-10 w-10 animate-spin text-sky-600" />
          <p className="mt-3 text-sm font-semibold text-slate-600">
            Chargement de VolleyScore...
          </p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-3xl border border-rose-200 bg-surface p-8 text-center shadow-sm">
          <h1 className="text-lg font-extrabold text-slate-900">
            {IS_STATIC_SITE ? 'Données indisponibles' : 'Serveur local indisponible'}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {error || (IS_STATIC_SITE ? 'Impossible de charger les données.' : 'Impossible de joindre /api/data.')}
          </p>
          <button
            onClick={() => {
              setLoading(true);
              loadData();
            }}
            className="mt-5 rounded-xl bg-ink px-5 py-2 text-sm font-bold text-white"
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-surface/95 backdrop-blur-md short:static">
        <div
          className="h-1 w-full transition-colors duration-300"
          style={{ backgroundColor: accentColor }}
        />
        <div className="mx-auto max-w-7xl px-gutter">
          <div className="flex flex-wrap items-center gap-3 py-3.5 short:py-2">
            {/* Brand */}
            <div className="mr-auto flex min-w-0 flex-1 items-center gap-3 lg:flex-none">
              <a
                href={hrefFor('dashboard')}
                onClick={(e) => handleLinkClick(e, hrefFor('dashboard'))}
                className="flex min-w-0 items-center gap-2.5 text-left"
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl shadow-sm transition-colors"
                  style={{ backgroundColor: accentColor, color: textColorOn(accentColor) }}
                >
                  <Volleyball className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-lg font-extrabold leading-none tracking-tight text-slate-900">
                    VolleyScore
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-semibold text-slate-500">
                    {data.config.regionName} · {data.config.seasonName}
                  </div>
                </div>
              </a>
            </div>

            <div className="order-last w-full lg:order-none lg:w-auto">
              <TeamPicker
                groups={teamsByDivision}
                currentDivision={currentDivision}
                selectedTeam={followedTeam}
                onSelect={handleSelectTeam}
              />
            </div>

            <PreferencesMenu
              preferences={preferences}
              onChange={updatePreferences}
              example={nameExample}
            />
          </div>

          {/* Primary Navigation Tabs */}
          <nav
            ref={horizontalScroller}
            aria-label="Navigation principale"
            className="scrollbar-none scroll-fade-x -mb-px flex items-center gap-1 overflow-x-auto overscroll-x-contain pb-0.5"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const href = hrefFor(item.id);
              return (
                <a
                  key={item.id}
                  href={href}
                  onClick={(e) => handleLinkClick(e, href)}
                  aria-current={active ? 'page' : undefined}
                  ref={active ? scrollIntoViewIfNeeded : undefined}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 text-sm font-bold transition sm:px-4 ${
                    active
                      ? 'border-(--accent-light) text-(--accent-light) dark:border-(--accent-dark) dark:text-(--accent-dark)'
                      : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                  }`}
                  style={active ? accentText : undefined}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </a>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-gutter pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pt-8 sm:pb-[max(2rem,env(safe-area-inset-bottom))]">
        {!IS_STATIC_SITE && activeTab === 'admin' ? (
          <AdminView
            data={data}
            tab={route.adminTab ?? 'import'}
            onDataChange={setData}
            onRefresh={loadData}
          />
        ) : activeTab === 'about' ? (
          <AboutView regionName={data.config.regionName} publishedAt={data.publishedAt} />
        ) : !currentDivision ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-surface p-12 text-center">
            <h2 className="text-lg font-extrabold text-slate-900">Aucune donnée importée</h2>
            {IS_STATIC_SITE ? (
              <p className="mt-1 text-sm text-slate-500">Revenez bientôt : les données n'ont pas encore été publiées.</p>
            ) : (
              <p className="mt-1 text-sm text-slate-500">
                Rendez-vous dans l'
                <a
                  href={hrefFor('admin')}
                  onClick={(e) => handleLinkClick(e, hrefFor('admin'))}
                  className="font-bold text-sky-700 hover:underline"
                >
                  administration
                </a>{' '}
                pour importer votre calendrier maître.
              </p>
            )}
          </div>
        ) : activeTab === 'dashboard' && followedTeam ? (
          <DashboardView
            division={currentDivision}
            team={followedTeam}
            teams={divisionTeams}
            school={followedSchool}
            schools={data.schools}
            standings={divisionStandings}
            tournaments={divisionTournaments}
            onNavigate={goTo}
          />
        ) : activeTab === 'standings' ? (
          <StandingsView
            key={currentDivision.id}
            division={currentDivision}
            standings={divisionStandings}
            standingsHistory={divisionStandingsHistory}
            tournaments={divisionTournaments}
            teams={resolvedTeams}
            schools={data.schools}
            followedTeamId={followedTeam?.id || ''}
          />
        ) : activeTab === 'results' ? (
          <ResultsView
            division={currentDivision}
            tournaments={divisionTournaments}
            selectedTournamentDate={route.tournamentDate}
            onSelectTournament={(date) => navigate(resultsHref(date))}
            teams={resolvedTeams}
            schools={data.schools}
            followedTeam={followedTeam}
          />
        ) : (
          <ScheduleView
            key={currentDivision.id}
            division={currentDivision}
            schools={data.schools}
            tournaments={divisionTournaments}
            resultsHref={resultsHref}
          />
        )}
      </main>
    </div>
  );
}

export default App;
