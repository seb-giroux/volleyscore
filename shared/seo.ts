/**
 * What search engines and link previews show for each public page: title, description, keywords and
 * canonical address. The app keeps <head> in sync while navigating (src/seo.ts); the public site
 * export writes it into each pre-generated page (server/exportPublic.ts) for crawlers and link
 * previews that don't run JavaScript.
 */
import { ABOUT_SLUG, divisionTabPath } from './routes.js';
import { DEFAULT_LANGUAGE, divisionName, seasonName, translator, type Language } from './language.js';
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

export function pageMeta(page: SeoPage, data: SeoData, language: Language = DEFAULT_LANGUAGE): PageMeta {
  const tr = translator(language);
  const region = data.config.regionName;
  const season = data.config.seasonName ? lowerFirst(seasonName(data.config.seasonName, language)) : '';
  const regionScope = tr(`volleyball scolaire du ${region}`, `${region} school volleyball`, `voleibol escolar del ${region}`);
  const scope = `${regionScope}${season ? `, ${season}` : ''}`;
  const division = 'division' in page ? divisionName(page.division.name, language) : '';
  const levels = uniqueIgnoringCase(data.divisions.map((d) => d.level?.toLocaleLowerCase('fr')));
  const genders = uniqueIgnoringCase(data.divisions.map((d) => d.gender && divisionName(d.gender, language).toLocaleLowerCase(language)));
  const keywords = (...specific: (string | undefined)[]) =>
    uniqueIgnoringCase([
      ...specific,
      tr('volleyball scolaire', 'school volleyball', 'voleibol escolar'),
      tr('volleyball secondaire', 'high school volleyball', 'voleibol de secundaria'),
      'RSEQ',
      tr('tournoi de volleyball', 'volleyball tournament', 'torneo de voleibol'),
      tr('résultats', 'results', 'resultados'),
      tr('classement', 'standings', 'clasificación'),
      tr('horaire', 'schedule', 'horario'),
      region,
      ...REGION_KEYWORDS,
      ...levels,
      ...genders,
      ...mainCities(data),
      SITE_NAME,
    ]);
  const homeDescription = tr(
    `Résultats, classements et horaires des tournois de ${scope}`,
    `Tournament results, standings and schedules for ${scope}`,
    `Resultados, clasificaciones y horarios de los torneos de ${scope}`
  ) + (levels.length ? `${tr(' : ', ': ', ': ')}${new Intl.ListFormat(language).format(levels)}.` : '.');

  switch (page.kind) {
    case 'home':
      return {
        title: `${SITE_NAME} — ${tr(`Volleyball scolaire du ${region}`, `${region} school volleyball`, `Voleibol escolar del ${region}`)}`,
        description: homeDescription,
        keywords: keywords(),
        path: '',
      };
    case 'about':
      return {
        title: withSiteName(tr('À propos', 'About', 'Acerca de')),
        description: tr(
          `${SITE_NAME} suit le volleyball scolaire du ${region} : classements, résultats et horaires des tournois, d'après les documents officiels du RSEQ.`,
          `${SITE_NAME} tracks ${regionScope}: standings, tournament results and schedules from official RSEQ documents.`,
          `${SITE_NAME} sigue el ${regionScope}: clasificaciones, resultados y horarios de los torneos según los documentos oficiales del RSEQ.`
        ),
        keywords: keywords(),
        path: ABOUT_SLUG,
      };
    case 'notFound':
      return { title: withSiteName(tr('Page introuvable', 'Page not found', 'Página no encontrada')), description: homeDescription, keywords: keywords() };
    case 'teams': {
      const count = data.teams.filter((t) => t.divisionId === page.division.id).length;
      const teams = `${count > 1 ? `Les ${count} équipes` : 'Les équipes'} ${division}`;
      const describe = (s: string) => tr(
        `${teams} en ${s} : résultats, classement et horaire de chacune.`,
        `Results, standings and schedules for ${division} teams in ${s}.`,
        `Resultados, clasificación y horarios de los equipos de ${division} en ${s}.`
      );
      return {
        title: withSiteName(tr('Équipes', 'Teams', 'Equipos'), division),
        description: fitDescription(describe(scope), describe(regionScope)),
        keywords: keywords(division),
        path: divisionTabPath(page.division.id, 'dashboard'),
      };
    }
    case 'team': {
      const { team, school } = page;
      const city = school?.city;
      const otherNames = uniqueIgnoringCase([team.displayName, team.nickname, team.name, city]).slice(1);
      const names = otherNames.length ? `${team.displayName} (${otherNames.join(', ')})` : team.displayName;
      const describe = (name: string, s: string) => tr(
        `${name}, ${division} : résultats, classement et horaire en ${s}.`,
        `${name}, ${division}: results, standings and schedule for ${s}.`,
        `${name}, ${division}: resultados, clasificación y horario de ${s}.`
      );
      return {
        title: withSiteName(team.displayName, division),
        description: fitDescription(
          tr(`${names}, ${division} : résultats des tournois, classement et horaire en ${scope}.`,
            `${names}, ${division}: tournament results, standings and schedule for ${scope}.`,
            `${names}, ${division}: resultados de torneos, clasificación y horario de ${scope}.`),
          describe(names, scope), describe(names, regionScope), describe(team.displayName, regionScope)
        ),
        keywords: keywords(team.displayName, team.nickname, team.name, division, city),
        path: divisionTabPath(page.division.id, 'dashboard', team.id),
      };
    }
    case 'standings': {
      const describe = (s: string) => tr(
        `Classement ${division} en ${s} : rang, sets, points et éthique de chaque équipe.`,
        `${division} standings for ${s}: each team’s rank, sets, points and sportsmanship.`,
        `Clasificación de ${division} en ${s}: posición, sets, puntos y juego limpio de cada equipo.`
      );
      return {
        title: withSiteName(tr('Classement', 'Standings', 'Clasificación'), division),
        description: fitDescription(describe(scope), describe(regionScope)),
        keywords: keywords(division),
        path: divisionTabPath(page.division.id, 'standings'),
      };
    }
    case 'tournaments': {
      const describe = (s: string) => tr(
        `Résultats et horaires des tournois ${division} en ${s} : matchs, sets et lieux.`,
        `${division} tournament results and schedules for ${s}: matches, sets and venues.`,
        `Resultados y horarios de los torneos de ${division} en ${s}: partidos, sets y sedes.`
      );
      return {
        title: withSiteName(tr('Tournois', 'Tournaments', 'Torneos'), division),
        description: fitDescription(describe(scope), describe(regionScope)),
        keywords: keywords(division),
        path: divisionTabPath(page.division.id, 'tournaments'),
      };
    }
  }
}
