import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  History,
  Info,
  LayoutDashboard,
  ListOrdered,
  Lock,
  MessageSquarePlus,
  Trophy,
  Volleyball,
  type LucideIcon,
} from 'lucide-react';
import type { AppDataBundle, ResolvedTeam } from '../shared/types.js';
import { resolveTeam } from '../shared/normalize.js';
import { DEFAULT_DIVISION_ID } from '../shared/routes.js';
import { pageMeta, SITE_NAME, type SeoPage } from '../shared/seo.js';
import { fetchAppData } from './api.js';
import { applyPageMeta } from './seo.js';
import { BASE_PATH, IS_STATIC_SITE } from './site.js';
import { AdminView } from './components/AdminView.js';
import { AboutView } from './components/AboutView.js';
import { DashboardView } from './components/DashboardView.js';
import { StandingsView } from './components/StandingsView.js';
import { TeamPreviewContext } from './components/TeamLink.js';
import { TeamPicker } from './components/TeamPicker.js';
import { TeamPreviewDialog } from './components/TeamPreviewDialog.js';
import { UpdatesDialog } from './components/UpdatesDialog.js';
import { FeedbackDialog } from './components/FeedbackDialog.js';
import { FollowConfirmation, FollowPrompt, TeamChooser } from './components/TeamChooser.js';
import { TournamentsView } from './components/TournamentsView.js';
import { PreferencesMenu } from './components/PreferencesMenu.js';
import { usePreferences } from './preferences.js';
import { createI18n, LanguageContext } from './i18n.js';
import { horizontalScroller } from './scrollers.js';
import {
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

// Keeps the active tab visible when the nav scrolls horizontally (narrow or landscape phones).
function scrollIntoViewIfNeeded(el: HTMLElement | null) {
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

const NAV_ITEMS: readonly { id: TabId; icon: LucideIcon }[] = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'standings', icon: ListOrdered },
  { id: 'tournaments', icon: Trophy },
  { id: 'about', icon: Info },
  // The admin portal only exists on the local server, never on the published static site
  ...(IS_STATIC_SITE ? [] : [{ id: 'admin' as const, icon: Lock }]),
];

export function App() {
  const [data, setData] = useState<AppDataBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [preferences, updatePreferences] = usePreferences();
  const ui = useMemo(() => createI18n(preferences.language), [preferences.language]);
  const navLabels: Record<TabId, string> = {
    dashboard: ui.myTeam, standings: ui.standings, tournaments: ui.tournaments, about: ui.about, admin: 'Admin',
  };

  const locationHref = useLocationHref();
  const route = useMemo(() => {
    const url = new URL(locationHref, window.location.origin);
    return parseRoute(url.pathname, url.search);
  }, [locationHref]);
  const activeTab = route.tab;

  // Last division viewed: used for "/" when no team is followed, and while on the admin page
  const [rememberedDivisionId, setRememberedDivisionId] = useState<string>(
    () => localStorage.getItem(STORAGE_DIV) || DEFAULT_DIVISION_ID
  );
  // Followed team: changes only when the visitor chooses a team (team menu or welcome screen),
  // never when a link opens the page of another team
  const [savedTeamId, setSavedTeamId] = useState<string>(
    () => localStorage.getItem(STORAGE_TEAM) || ''
  );

  const loadData = useCallback(async () => {
    try {
      const bundle = await fetchAppData();
      setData(bundle);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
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
    const savedTeamDivisionId = data.teams.find((t) => t.id === savedTeamId)?.divisionId;
    return (
      byId(route.divisionId) ??
      byId(savedTeamDivisionId) ??
      byId(rememberedDivisionId) ??
      byId(DEFAULT_DIVISION_ID) ??
      data.divisions[0]
    );
  }, [data, route.divisionId, savedTeamId, rememberedDivisionId]);

  const divisionTeams = useMemo(
    () =>
      currentDivision
        ? resolvedTeams
            .filter((t) => t.divisionId === currentDivision.id)
            .sort((a, b) => a.displayName.localeCompare(b.displayName, ui.locale))
        : [],
    [resolvedTeams, currentDivision, ui.locale]
  );

  const teamsByDivision = useMemo(
    () =>
      (data?.divisions ?? [])
        .map((division) => ({
          division,
          teams: resolvedTeams
            .filter((t) => t.divisionId === division.id)
            .sort((a, b) => a.displayName.localeCompare(b.displayName, ui.locale)),
        }))
        .filter((group) => group.teams.length > 0),
    [data, resolvedTeams, ui.locale]
  );

  // Team whose page is shown: the one in the URL, else the followed team if it plays in this
  // division. Never a default team, so that a first visit leads to the team chooser.
  const viewedTeam = useMemo(() => {
    const fromRoute = route.teamSlug
      ? divisionTeams.find(
          (t) => t.id === route.teamSlug || teamSlugFor(t.id, t.divisionId) === route.teamSlug
        )
      : undefined;
    return fromRoute ?? divisionTeams.find((t) => t.id === savedTeamId);
  }, [divisionTeams, route.teamSlug, savedTeamId]);

  // Followed team, whatever the division being viewed
  const savedTeam = useMemo(
    () => resolvedTeams.find((t) => t.id === savedTeamId),
    [resolvedTeams, savedTeamId]
  );
  // Page of a team opened from a link (or a search result) that the visitor doesn't follow
  const viewingOtherTeam = Boolean(viewedTeam && viewedTeam.id !== savedTeam?.id);
  const pageUi = useMemo(
    () => (viewingOtherTeam ? { ...ui, ...ui.viewedTeamWording } : ui),
    [ui, viewingOtherTeam]
  );
  const [justFollowedId, setJustFollowedId] = useState<string>();
  const [followPromptDismissed, setFollowPromptDismissed] = useState(false);
  const [previewTeamId, setPreviewTeamId] = useState<string>();
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const previewTeam = divisionTeams.find((team) => team.id === previewTeamId);

  useEffect(() => {
    setPreviewTeamId(undefined);
  }, [locationHref]);

  useEffect(() => {
    if (activeTab !== 'dashboard') setJustFollowedId(undefined);
  }, [activeTab]);

  useEffect(() => {
    if (!currentDivision) return;
    localStorage.setItem(STORAGE_DIV, currentDivision.id);
    setRememberedDivisionId(currentDivision.id);
  }, [currentDivision]);

  // Canonicalize the URL (fill in division/team, fix unknown or invalid paths)
  useEffect(() => {
    if (!data) return;
    let canonical: string | undefined;
    if (activeTab === 'admin') canonical = buildAdminHref(route.adminTab);
    else if (activeTab === 'dashboard' && !route.divisionId && !viewedTeam) {
      // First visit on the home page: stay there (team chooser) instead of picking a division
      canonical = undefined;
    } else if (currentDivision) {
      // Drop a ?tournoi= that is neither a scheduled date nor an imported tournament of the division
      const tournamentDate =
        route.tournamentDate &&
        (currentDivision.schedule.some((ev) => ev.date === route.tournamentDate) ||
          data.tournaments.some(
            (t) => t.divisionId === currentDivision.id && t.date === route.tournamentDate
          ))
          ? route.tournamentDate
          : undefined;
      canonical = buildHref(activeTab, currentDivision.id, viewedTeam?.id, tournamentDate);
    }
    if (canonical && canonical !== locationHref) navigate(canonical, { replace: true });
  }, [
    data,
    activeTab,
    route.adminTab,
    route.tournamentDate,
    currentDivision,
    viewedTeam,
    locationHref,
  ]);

  const viewedSchool = useMemo(
    () => data?.schools.find((s) => s.id === viewedTeam?.schoolId),
    [data, viewedTeam]
  );

  // Browser tab title, and the description and canonical address search engines read
  useEffect(() => {
    if (activeTab === 'admin') {
      const scope = route.adminTab && ui.adminTabs[route.adminTab];
      document.title = `${[ui.tr('Administration', 'Administration', 'Administración'), scope].filter(Boolean).join(' · ')} — ${SITE_NAME}`;
      return;
    }
    if (!data) return;
    let page: SeoPage;
    if (activeTab === 'about') page = { kind: 'about' };
    else if (!currentDivision) page = { kind: 'home' };
    else if (activeTab !== 'dashboard') page = { kind: activeTab, division: currentDivision };
    else if (viewedTeam) {
      page = { kind: 'team', division: currentDivision, team: viewedTeam, school: viewedSchool };
    } else if (route.divisionId) page = { kind: 'teams', division: currentDivision };
    else page = { kind: 'home' };
    applyPageMeta(pageMeta(page, data, ui.language), ui.locale);
  }, [data, activeTab, route.adminTab, route.divisionId, currentDivision, viewedTeam, viewedSchool, ui]);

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

  // Absent from a data.json published before the schedules were imported
  const divisionSchedules = useMemo(
    () =>
      data && currentDivision
        ? (data.schedules ?? []).filter((s) => s.divisionId === currentDivision.id)
        : [],
    [data, currentDivision]
  );

  const hrefFor = (tab: TabId) => {
    // "Mon équipe" always leads back to the followed team, even from another team or division
    if (tab === 'dashboard' && savedTeam) {
      return buildHref('dashboard', savedTeam.divisionId, savedTeam.id);
    }
    if (tab === 'dashboard' && !viewedTeam && !route.divisionId) return `${BASE_PATH}/`;
    return buildHref(tab, currentDivision?.id, viewedTeam?.id);
  };
  const savedTeamHref =
    savedTeam && buildHref(isDivisionTab(activeTab) ? activeTab : 'dashboard', savedTeam.divisionId, savedTeam.id);
  const tournamentHref = (tournamentDate: string) =>
    buildHref('tournaments', currentDivision?.id, viewedTeam?.id, tournamentDate);
  const goTo = (tab: TabId, tournamentDate?: string) =>
    navigate(buildHref(tab, currentDivision?.id, viewedTeam?.id, tournamentDate));

  // Explicit choice (team menu or welcome screen): the only way to change the followed team
  const handleSelectTeam = (teamId: string) => {
    const divisionId = resolvedTeams.find((t) => t.id === teamId)?.divisionId;
    if (!divisionId) return;
    localStorage.setItem(STORAGE_TEAM, teamId);
    setSavedTeamId(teamId);
    if (isDivisionTab(activeTab)) {
      // Same division: stay on the same tournament
      const tournamentDate =
        divisionId === currentDivision?.id ? route.tournamentDate : undefined;
      navigate(buildHref(activeTab, divisionId, teamId, tournamentDate));
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <Volleyball className="mx-auto h-10 w-10 animate-spin text-sky-600" />
          <p className="mt-3 text-sm font-semibold text-slate-600">
            {ui.loading}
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
            {IS_STATIC_SITE ? ui.unavailable : ui.serverUnavailable}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {IS_STATIC_SITE ? ui.loadError : ui.serverError}
          </p>
          {error && <p className="mt-2 break-words text-xs text-slate-500">{error}</p>}
          <button
            onClick={() => {
              setLoading(true);
              loadData();
            }}
            className="mt-5 rounded-xl bg-ink px-5 py-2 text-sm font-bold text-white"
          >
            {ui.retry}
          </button>
        </div>
      </div>
    );
  }

  const dataUpdatedAt = data.dataUpdatedAt ?? data.publishedAt;

  // No team of the visitor on this division page
  const followPrompt = currentDivision &&
    !viewedTeam &&
    !followPromptDismissed && (
      <FollowPrompt
        savedTeam={savedTeam}
        savedTeamHref={savedTeamHref}
        chooseHref={buildHref('dashboard', currentDivision.id)}
        onClose={() => setFollowPromptDismissed(true)}
      />
    );

  const content = (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-black/15 bg-brand text-white shadow-xs dark:border-white/10 short:static">
        <div className="mx-auto max-w-7xl px-gutter">
          <div className="flex flex-wrap items-center gap-3 py-3.5 short:py-2">
            {/* Brand */}
            <div className="mr-auto flex min-w-0 flex-1 items-center gap-3 lg:flex-none">
              <a
                href={`${BASE_PATH}/`}
                onClick={(e) => handleLinkClick(e, `${BASE_PATH}/`)}
                className="flex min-w-0 items-center gap-2.5 text-left"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold text-[#143e37] shadow-sm">
                  <Volleyball className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h1 className="font-display text-lg font-extrabold leading-none tracking-tight text-white">
                    {SITE_NAME}
                  </h1>
                  <div className="mt-0.5 truncate text-[11px] font-semibold text-white/70">
                    {data.config.regionName} · {ui.season(data.config.seasonName)}
                  </div>
                </div>
              </a>
            </div>

            <div className="order-last w-full lg:order-none lg:w-auto">
              <TeamPicker
                groups={teamsByDivision}
                currentDivision={currentDivision}
                selectedTeam={savedTeam}
                onSelect={handleSelectTeam}
              />
            </div>

            <PreferencesMenu
              preferences={preferences}
              onChange={updatePreferences}
            />
          </div>

          {/* Primary Navigation Tabs */}
          <nav
            ref={horizontalScroller}
            aria-label={ui.navigation}
            className="scrollbar-none scroll-fade-x -mb-px flex items-center gap-1 overflow-x-auto overscroll-x-contain pb-0.5"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              // On another team's page, "Mon équipe" leads to the followed team: not this page
              const active =
                activeTab === item.id && !(item.id === 'dashboard' && viewingOtherTeam && savedTeam);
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
                      ? 'border-gold-bright text-gold-bright'
                      : 'border-transparent text-white/70 hover:border-white/30 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{navLabels[item.id]}</span>
                </a>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <LanguageContext value={pageUi}>
        <main className="mx-auto w-full max-w-7xl flex-1 px-gutter py-6 sm:py-8">
          {!IS_STATIC_SITE && activeTab === 'admin' ? (
            <AdminView
              data={data}
              tab={route.adminTab ?? 'import'}
              onDataChange={setData}
              onRefresh={loadData}
            />
          ) : activeTab === 'about' ? (
            <AboutView regionName={data.config.regionName} onOpenFeedback={() => setFeedbackOpen(true)} />
          ) : !currentDivision ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-surface p-12 text-center">
              <h2 className="text-lg font-extrabold text-slate-900">{ui.noData}</h2>
              {IS_STATIC_SITE ? (
                <p className="mt-1 text-sm text-slate-500">{ui.checkBack}</p>
              ) : (
                <p className="mt-1 text-sm text-slate-500">
                  {ui.goToAdmin}
                  <a
                    href={hrefFor('admin')}
                    onClick={(e) => handleLinkClick(e, hrefFor('admin'))}
                    className="font-bold text-sky-700 hover:underline"
                  >
                    {ui.adminLink}
                  </a>{' '}
                  {ui.importCalendar}
                </p>
              )}
            </div>
          ) : activeTab === 'dashboard' && viewedTeam ? (
            <>
              {followPrompt}
              {justFollowedId === viewedTeam.id && (
                <FollowConfirmation team={viewedTeam} onClose={() => setJustFollowedId(undefined)} />
              )}
              <DashboardView
                division={currentDivision}
                team={viewedTeam}
                teams={divisionTeams}
                school={viewedSchool}
                schools={data.schools}
                standings={divisionStandings}
                tournaments={divisionTournaments}
                schedules={divisionSchedules}
                onNavigate={goTo}
              />
            </>
          ) : activeTab === 'dashboard' ? (
            <TeamChooser
              key={currentDivision.id}
              regionName={data.config.regionName}
              groups={teamsByDivision}
              schools={data.schools}
              nameOrder={preferences.nameOrder}
              initialDivisionId={route.divisionId}
              savedTeam={savedTeam}
              savedTeamDivisionName={data.divisions.find((d) => d.id === savedTeam?.divisionId)?.name}
              savedTeamHref={savedTeamHref}
              browseHref={buildHref('standings', currentDivision.id)}
              onSelect={(teamId) => {
                setJustFollowedId(teamId);
                handleSelectTeam(teamId);
                window.scrollTo(0, 0);
              }}
            />
          ) : (
            <>
              {followPrompt}
              {activeTab === 'standings' ? (
                <StandingsView
                  key={currentDivision.id}
                  division={currentDivision}
                  standings={divisionStandings}
                  standingsHistory={divisionStandingsHistory}
                  tournaments={divisionTournaments}
                  teams={resolvedTeams}
                  schools={data.schools}
                  followedTeamId={viewedTeam?.id || ''}
                />
              ) : (
                <TournamentsView
                  key={currentDivision.id}
                  division={currentDivision}
                  tournaments={divisionTournaments}
                  schedules={divisionSchedules}
                  selectedDate={route.tournamentDate}
                  tournamentHref={tournamentHref}
                  teams={resolvedTeams}
                  divisionTeams={divisionTeams}
                  schools={data.schools}
                  followedTeam={viewedTeam}
                />
              )}
            </>
          )}
        </main>
      </LanguageContext>

      <footer className="border-t border-slate-200/80">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-2 px-gutter pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-between">
          {dataUpdatedAt ? (
            <button
              type="button"
              onClick={() => setUpdatesOpen(true)}
              title={ui.recentUpdatesHint}
              className="touch-target inline-flex items-center gap-1.5 rounded-md text-xs text-slate-500 transition hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
            >
              <History className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
              <span>
                {ui.updated}{' '}
                <time
                  dateTime={dataUpdatedAt}
                  className="underline decoration-slate-300 underline-offset-3 hover:decoration-current"
                >
                  {ui.dateTime(dataUpdatedAt)}
                </time>
              </span>
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={() => setFeedbackOpen(true)}
            className="touch-target inline-flex items-center gap-1.5 rounded-md text-xs text-slate-500 transition hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
          >
            <MessageSquarePlus className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
            <span className="underline decoration-slate-300 underline-offset-3 hover:decoration-current">
              {ui.reportOrIdea}
            </span>
          </button>
        </div>
      </footer>
    </div>
  );
  const updatesFilterDivision =
    (savedTeam ? data.divisions.find((d) => d.id === savedTeam.divisionId) : undefined) ?? currentDivision;
  return (
    <LanguageContext value={ui}>
      <TeamPreviewContext value={setPreviewTeamId}>
        {content}
        {previewTeam && currentDivision && (
          <TeamPreviewDialog
            key={previewTeam.id}
            team={previewTeam}
            division={currentDivision}
            teams={divisionTeams}
            schools={schoolMap}
            standings={divisionStandings}
            tournaments={divisionTournaments}
            onDismiss={() => setPreviewTeamId(undefined)}
          />
        )}
        {updatesOpen && (
          <UpdatesDialog
            data={data}
            filterDivision={updatesFilterDivision}
            savedTeam={savedTeam}
            onDismiss={() => setUpdatesOpen(false)}
          />
        )}
        {feedbackOpen && (
          <FeedbackDialog
            context={{
              page: window.location.href,
              division: currentDivision?.name,
              team: viewedTeam?.displayName ?? savedTeam?.displayName,
            }}
            onDismiss={() => setFeedbackOpen(false)}
          />
        )}
      </TeamPreviewContext>
    </LanguageContext>
  );
}

export default App;
