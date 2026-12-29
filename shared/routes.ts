/** URL slug of each public tab: /{divisionId}/{slug}. Also used to pre-generate the static site's pages. */
export const DIVISION_TAB_SLUGS = {
  dashboard: 'equipe',
  standings: 'classement',
  results: 'resultats',
  schedule: 'horaire',
} as const;
