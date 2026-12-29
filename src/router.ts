import { useSyncExternalStore } from 'react';
import type { MouseEvent } from 'react';
import { DIVISION_TAB_SLUGS } from '../shared/routes.js';
import { BASE_PATH, IS_STATIC_SITE } from './site.js';

export type TabId = 'dashboard' | 'standings' | 'results' | 'schedule' | 'admin';
export type DivisionTabId = Exclude<TabId, 'admin'>;

const TAB_SLUGS: Record<TabId, string> = {
  ...DIVISION_TAB_SLUGS,
  admin: 'admin',
};

const TEAM_PARAM = 'equipe';
const NAVIGATE_EVENT = 'volleyscore:navigate';

export interface Route {
  tab: TabId;
  divisionId?: string;
  teamSlug?: string;
}

export function isDivisionTab(tab: TabId): tab is DivisionTabId {
  return tab !== 'admin';
}

function tabFromSlug(slug: string): TabId | undefined {
  const tab = (Object.keys(TAB_SLUGS) as TabId[]).find((t) => TAB_SLUGS[t] === slug);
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
 *   /{divisionId}/{equipe|classement|resultats|horaire}?equipe={teamSlug}
 *   /admin
 * A bare tab slug (e.g. /resultats) or bare division (e.g. /benjamin-feminin-d3) is accepted
 * and later canonicalized by the app.
 */
export function parseRoute(pathname: string, search: string): Route {
  const segments = stripBasePath(pathname).split('/').filter(Boolean).map(safeDecode);
  const teamSlug = new URLSearchParams(search).get(TEAM_PARAM) || undefined;

  if (segments.length === 0) return { tab: 'dashboard', teamSlug };

  if (segments.length === 1) {
    const tab = tabFromSlug(segments[0]);
    if (tab && !isDivisionTab(tab)) return { tab };
    if (tab) return { tab, teamSlug };
    return { tab: 'dashboard', divisionId: segments[0], teamSlug };
  }

  const tab = tabFromSlug(segments[1]);
  return {
    tab: tab && isDivisionTab(tab) ? tab : 'dashboard',
    divisionId: segments[0],
    teamSlug,
  };
}

export function teamSlugFor(teamId: string, divisionId: string) {
  const prefix = `${divisionId}__`;
  return teamId.startsWith(prefix) ? teamId.slice(prefix.length) : teamId;
}

export function buildHref(tab: TabId, divisionId?: string, teamId?: string) {
  if (!isDivisionTab(tab) || !divisionId) return `${BASE_PATH}/${TAB_SLUGS[tab]}`;
  const path = `${BASE_PATH}/${encodeURIComponent(divisionId)}/${TAB_SLUGS[tab]}`;
  if (!teamId) return path;
  const params = new URLSearchParams({ [TEAM_PARAM]: teamSlugFor(teamId, divisionId) });
  return `${path}?${params}`;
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
