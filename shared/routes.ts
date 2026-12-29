/** URL slug of each public tab: /{divisionId}/{slug}. Also used to pre-generate the static site's pages. */
export const DIVISION_TAB_SLUGS = {
  dashboard: 'equipe',
  standings: 'classement',
  results: 'resultats',
  schedule: 'horaire',
} as const;

/** URL slug of the "À propos" page: /{slug}, outside any division. */
export const ABOUT_SLUG = 'a-propos';
