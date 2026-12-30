/** URL slug of each public tab: /{divisionId}/{slug}. Also used to pre-generate the static site's pages. */
export const DIVISION_TAB_SLUGS = {
  dashboard: 'equipe',
  standings: 'classement',
  tournaments: 'tournois',
} as const;

/**
 * Slugs of former tabs, now merged into another one, kept so that shared links still work: the app
 * redirects them to the new tab's URL.
 */
export const LEGACY_DIVISION_TAB_SLUGS: Record<string, keyof typeof DIVISION_TAB_SLUGS> = {
  resultats: 'tournaments',
  horaire: 'tournaments',
};

/** URL slug of the "À propos" page: /{slug}, outside any division. */
export const ABOUT_SLUG = 'a-propos';

/** Division shown when the URL has none and the visitor never chose one (first visit, crawlers). */
export const DEFAULT_DIVISION_ID = 'benjamin-feminin-d3';

/** Query parameter of the followed team: /{divisionId}/{tab}?equipe={teamSlug}. */
export const TEAM_QUERY_PARAM = 'equipe';

/** A team's id in URLs: without its "{divisionId}__" prefix, already given by the path. */
export function teamSlugFor(teamId: string, divisionId: string) {
  const prefix = `${divisionId}__`;
  return teamId.startsWith(prefix) ? teamId.slice(prefix.length) : teamId;
}

/**
 * Address of a division tab relative to the site root (no leading slash), with the team if given:
 * {divisionId}/{slug}[?equipe={teamSlug}].
 */
export function divisionTabPath(
  divisionId: string,
  tab: keyof typeof DIVISION_TAB_SLUGS,
  teamId?: string
) {
  const path = `${encodeURIComponent(divisionId)}/${DIVISION_TAB_SLUGS[tab]}`;
  if (!teamId) return path;
  return `${path}?${new URLSearchParams({ [TEAM_QUERY_PARAM]: teamSlugFor(teamId, divisionId) })}`;
}
