/**
 * What search engines and link previews show for each public page: title, description, keywords and
 * canonical address. The app keeps <head> in sync while navigating (src/seo.ts); the public site
 * export writes it into each pre-generated page (server/exportPublic.ts) for crawlers and link
 * previews that don't run JavaScript.
 */
import { ABOUT_SLUG, divisionTabPath } from './routes.js';
import type { AppDataBundle, Division, ResolvedTeam, School } from './types.js';

export const SITE_NAME = 'VolleyScore';

/** Address of the public site; the VOLLEYSCORE_SITE_URL environment variable overrides it at build time. */
export const DEFAULT_SITE_URL = 'https://volleydescantons.com/';

/** The site address as an absolute URL ending with "/"; its path is the app's base path. */
export function normalizeSiteUrl(raw?: string) {
  const value = raw?.trim() || DEFAULT_SITE_URL;
  const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`);
  url.search = '';
  url.hash = '';
  url.pathname = url.pathname.replace(/\/*$/, '/');
  return url.href;
}

export type SeoPage =
  | { kind: 'home' | 'about' | 'notFound' }
  /** teams: the team chooser of a division (/{divisionId}/equipe without a team). */
  | { kind: 'teams' | 'standings' | 'tournaments'; division: Division }
  | { kind: 'team'; division: Division; team: ResolvedTeam; school?: School };

export interface PageMeta {
  title: string;
  description: string;
  keywords: string[];
  /** Canonical address relative to the site root ('' for the home page); none for the 404 page. */
  path?: string;
}

export type SeoData = Pick<AppDataBundle, 'config' | 'divisions' | 'teams' | 'schools'>;

/** Areas covered by the RSEQ Cantons-de-l'Est, as people name them in searches. */
const REGION_KEYWORDS = ["Cantons-de-l'Est", 'Estrie', 'Centre-du-Québec'];
const TOPIC_KEYWORDS = [
  'volleyball scolaire',
  'volleyball secondaire',
  'RSEQ',
  'tournoi de volleyball',
  'résultats',
  'classement',
  'horaire',
];
const MAX_CITY_KEYWORDS = 8;
/** Longer descriptions get cut off in search results (Bing flags them as too long). */
const MAX_DESCRIPTION_LENGTH = 160;

/** The first description short enough for search results, the last (shortest) one otherwise. */
const fitDescription = (...candidates: string[]) =>
  candidates.find((text) => text.length <= MAX_DESCRIPTION_LENGTH) ?? candidates[candidates.length - 1];

const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase('fr') + text.slice(1);

function uniqueIgnoringCase(items: (string | undefined)[]) {
  const seen = new Set<string>();
  return items.filter((item): item is string => {
    const key = item?.trim().toLocaleLowerCase('fr');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** "a, b et c" */
function frenchList(items: string[]) {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} et ${items.at(-1)}`;
}

/** Cities with the most teams first, without the borough ("Sherbrooke (Lennoxville)" → "Sherbrooke"). */
function mainCities({ teams, schools }: SeoData) {
  const cityOf = new Map(schools.map((s) => [s.id, s.city.replace(/\s*\(.*\)\s*$/, '').trim()]));
  const counts = new Map<string, number>();
  for (const team of teams) {
    const city = team.schoolId && cityOf.get(team.schoolId);
    if (city) counts.set(city, (counts.get(city) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
    .slice(0, MAX_CITY_KEYWORDS)
    .map(([city]) => city);
}

const withSiteName = (...parts: (string | undefined)[]) =>
  `${parts.filter(Boolean).join(' · ')} — ${SITE_NAME}`;

export function pageMeta(page: SeoPage, data: SeoData): PageMeta {
  const region = data.config.regionName;
  const season = data.config.seasonName ? lowerFirst(data.config.seasonName) : '';
  const regionScope = `volleyball scolaire du ${region}`;
  const scope = `${regionScope}${season ? `, ${season}` : ''}`;
  const levels = uniqueIgnoringCase(data.divisions.map((d) => d.level?.toLocaleLowerCase('fr')));
  const genders = uniqueIgnoringCase(data.divisions.map((d) => d.gender?.toLocaleLowerCase('fr')));
  const keywords = (...specific: (string | undefined)[]) =>
    uniqueIgnoringCase([
      ...specific,
      ...TOPIC_KEYWORDS,
      region,
      ...REGION_KEYWORDS,
      ...levels,
      ...genders,
      ...mainCities(data),
      SITE_NAME,
    ]);
  const homeDescription = `Résultats, classements et horaires des tournois de ${scope}${
    levels.length ? ` : ${frenchList(levels)}` : ''
  }.`;

  switch (page.kind) {
    case 'home':
      return {
        title: `${SITE_NAME} — Volleyball scolaire du ${region}`,
        description: homeDescription,
        keywords: keywords(),
        path: '',
      };
    case 'about':
      return {
        title: withSiteName('À propos'),
        description: `${SITE_NAME} suit le volleyball scolaire du ${region} : classements, résultats et horaires des tournois, d'après les documents officiels du RSEQ.`,
        keywords: keywords(),
        path: ABOUT_SLUG,
      };
    case 'notFound':
      return { title: withSiteName('Page introuvable'), description: homeDescription, keywords: keywords() };
    case 'teams': {
      const { division } = page;
      const count = data.teams.filter((t) => t.divisionId === division.id).length;
      const teams = `${count > 1 ? `Les ${count} équipes` : 'Les équipes'} ${division.name}`;
      return {
        title: withSiteName('Équipes', division.name),
        description: fitDescription(
          `${teams} en ${scope} : résultats, classement et horaire de chacune.`,
          `${teams} en ${regionScope} : résultats, classement et horaire de chacune.`
        ),
        keywords: keywords(division.name),
        path: divisionTabPath(division.id, 'dashboard'),
      };
    }
    case 'team': {
      const { division, team, school } = page;
      const city = school?.city;
      const otherNames = uniqueIgnoringCase([team.displayName, team.nickname, team.name, city]).slice(1);
      const names = otherNames.length ? `${team.displayName} (${otherNames.join(', ')})` : team.displayName;
      return {
        title: withSiteName(team.displayName, division.name),
        description: fitDescription(
          `${names}, ${division.name} : résultats des tournois, classement et horaire en ${scope}.`,
          `${names}, ${division.name} : résultats, classement et horaire en ${scope}.`,
          `${names}, ${division.name} : résultats, classement et horaire en ${regionScope}.`,
          `${team.displayName}, ${division.name} : résultats, classement et horaire en ${regionScope}.`
        ),
        keywords: keywords(team.displayName, team.nickname, team.name, division.name, city),
        path: divisionTabPath(division.id, 'dashboard', team.id),
      };
    }
    case 'standings':
      return {
        title: withSiteName('Classement', page.division.name),
        description: fitDescription(
          `Classement ${page.division.name} en ${scope} : rang, sets, points et éthique de chaque équipe.`,
          `Classement ${page.division.name} en ${regionScope} : rang, sets, points et éthique de chaque équipe.`
        ),
        keywords: keywords(page.division.name),
        path: divisionTabPath(page.division.id, 'standings'),
      };
    case 'tournaments':
      return {
        title: withSiteName('Tournois', page.division.name),
        description: fitDescription(
          `Résultats et horaires des tournois ${page.division.name} en ${scope} : matchs, sets et lieux.`,
          `Résultats et horaires des tournois ${page.division.name} en ${regionScope} : matchs, sets et lieux.`
        ),
        keywords: keywords(page.division.name),
        path: divisionTabPath(page.division.id, 'tournaments'),
      };
  }
}
