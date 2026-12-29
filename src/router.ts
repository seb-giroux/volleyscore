import { useSyncExternalStore } from 'react';
import type { MouseEvent } from 'react';
import { ABOUT_SLUG, DIVISION_TAB_SLUGS, LEGACY_DIVISION_TAB_SLUGS } from '../shared/routes.js';
import { BASE_PATH, IS_STATIC_SITE } from './site.js';

export type TabId = 'dashboard' | 'standings' | 'tournaments' | 'admin' | 'about';
export type DivisionTabId = Exclude<TabId, 'admin' | 'about'>;

const TAB_SLUGS: Record<TabId, string> = {
  ...DIVISION_TAB_SLUGS,
  admin: 'admin',
  about: ABOUT_SLUG,
};

export type AdminTab = 'import' | 'teams' | 'schools' | 'data' | 'settings';

const ADMIN_TAB_SLUGS: Record<AdminTab, string> = {
  import: 'importer',
  teams: 'equipes',
  schools: 'ecoles',
  data: 'saisons',
  settings: 'parametres',
};

export const ADMIN_TAB_LABELS: Record<AdminTab, string> = {
  import: 'Importer un PDF',
  teams: 'Équipes',
  schools: 'Écoles',
  data: 'Saisons & versions',
  settings: 'Paramètres',
};

const TEAM_PARAM = 'equipe';
const TOURNAMENT_PARAM = 'tournoi';
const NAVIGATE_EVENT = 'volleyscore:navigate';

export interface Route {
  tab: TabId;
  adminTab?: AdminTab;
  divisionId?: string;
  teamSlug?: string;
  /** Tournaments tab: date (YYYY-MM-DD) of the tournament to show; a default one when absent. */
  tournamentDate?: string;
}

export function isDivisionTab(tab: TabId): tab is DivisionTabId {
  return tab !== 'admin' && tab !== 'about';
}

function tabFromSlug(slug: string): TabId | undefined {
  const tab =
    (Object.keys(TAB_SLUGS) as TabId[]).find((t) => TAB_SLUGS[t] === slug) ??
    LEGACY_DIVISION_TAB_SLUGS[slug];
  // The public static site has no server, hence no administration
  return tab === 'admin' && IS_STATIC_SITE ? undefined : tab;
}

function stripBasePath(pathname: string) {
  if (!BASE_PATH) return pathname;
  if (pathname === BASE_PATH) return '/';
  return pathname.startsWith(`${BASE_PATH}/`) ? pathname.slice(BASE_PATH.length) : pathname;
}

function safeDecode(segment: string) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * URL scheme (below BASE_PATH, e.g. /volleyscore on GitHub Pages):
 *   /{divisionId}/{equipe|classement|tournois}?equipe={teamSlug}
 *   /{divisionId}/tournois?equipe={teamSlug}&tournoi={YYYY-MM-DD}
 *   /admin/{importer|equipes|ecoles|saisons|parametres}
 *   /a-propos
 * A bare tab slug (e.g. /tournois), bare division (e.g. /benjamin-feminin-d3), bare /admin or former
 * tab slug (/resultats, /horaire) is accepted and later canonicalized by the app.
 */
export function parseRoute(pathname: string, search: string): Route {
  const segments = stripBasePath(pathname).split('/').filter(Boolean).map(safeDecode);
  const params = new URLSearchParams(search);
  const teamSlug = params.get(TEAM_PARAM) || undefined;
  const tournamentDate = params.get(TOURNAMENT_PARAM) || undefined;

  if (segments.length === 0) return { tab: 'dashboard', teamSlug };

  if (tabFromSlug(segments[0]) === 'admin') {
    const adminTab = (Object.keys(ADMIN_TAB_SLUGS) as AdminTab[]).find(
      (t) => ADMIN_TAB_SLUGS[t] === segments[1]
    );
    return { tab: 'admin', adminTab: adminTab ?? 'import' };
  }

  if (segments.length === 1) {
    const tab = tabFromSlug(segments[0]);
    if (tab) return { tab, teamSlug, tournamentDate };
    return { tab: 'dashboard', divisionId: segments[0], teamSlug };
  }

  const tab = tabFromSlug(segments[1]);
  return {
    tab: tab && isDivisionTab(tab) ? tab : 'dashboard',
    divisionId: segments[0],
    teamSlug,
    tournamentDate,
  };
}

export function teamSlugFor(teamId: string, divisionId: string) {
  const prefix = `${divisionId}__`;
  return teamId.startsWith(prefix) ? teamId.slice(prefix.length) : teamId;
}

export function buildAdminHref(adminTab: AdminTab = 'import') {
  return `${BASE_PATH}/${TAB_SLUGS.admin}/${ADMIN_TAB_SLUGS[adminTab]}`;
}

export function buildHref(
  tab: TabId,
  divisionId?: string,
  teamId?: string,
  tournamentDate?: string
) {
  if (tab === 'admin') return buildAdminHref();
  if (!isDivisionTab(tab) || !divisionId) return `${BASE_PATH}/${TAB_SLUGS[tab]}`;
  const path = `${BASE_PATH}/${encodeURIComponent(divisionId)}/${TAB_SLUGS[tab]}`;
  const params = new URLSearchParams();
  if (teamId) params.set(TEAM_PARAM, teamSlugFor(teamId, divisionId));
  if (tab === 'tournaments' && tournamentDate) params.set(TOURNAMENT_PARAM, tournamentDate);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

function subscribe(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener(NAVIGATE_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(NAVIGATE_EVENT, onChange);
  };
}

function getLocationHref() {
  return window.location.pathname + window.location.search;
}

/** Current `pathname + search`, re-rendering on navigate() and browser back/forward. */
export function useLocationHref() {
  return useSyncExternalStore(subscribe, getLocationHref);
}

export function navigate(href: string, { replace = false }: { replace?: boolean } = {}) {
  if (href === getLocationHref()) return;
  const changesPage = new URL(href, window.location.origin).pathname !== window.location.pathname;
  if (replace) window.history.replaceState(null, '', href);
  else window.history.pushState(null, '', href);
  if (!replace && changesPage) window.scrollTo(0, 0);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

/** Client-side navigation for <a> links, keeping ctrl/cmd/middle-click "open in new tab". */
export function handleLinkClick(event: MouseEvent<HTMLAnchorElement>, href: string) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  event.preventDefault();
  navigate(href);
}
