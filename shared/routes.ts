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
