/**
 * Completes the public static site built by `vite build --mode static` (dist-public/):
 *   - data.json: what /api/data returns, without the admin-only import log;
 *   - one HTML entry per division/tab and for the "À propos" page so shared links answer 200 on
 *     hosts without SPA rewrites (GitHub Pages serves /a/b from a/b.html), plus 404.html as the
 *     fallback for other paths. Each gets its own title, description, canonical address and link
 *     preview tags (shared/seo.ts) for search engines and social networks;
 *   - sitemap.xml and robots.txt for search engines, and CNAME, the custom domain on GitHub Pages
 *     (a deployment replaces the whole branch).
 * The site address comes from VOLLEYSCORE_SITE_URL (default: shared/seo.ts). Read-only on data/.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  ABOUT_SLUG,
  DEFAULT_DIVISION_ID,
  DIVISION_TAB_SLUGS,
  LEGACY_DIVISION_TAB_SLUGS,
  divisionTabPath,
} from '../shared/routes.js';
import { SITE_NAME, normalizeSiteUrl, pageMeta, type PageMeta, type SeoPage } from '../shared/seo.js';
import type { AppDataBundle, Division } from '../shared/types.js';
import { DATA_DIR } from './fsStore.js';
import { getAllData } from './store.js';

const OUT_DIR = path.resolve(process.argv[2] || 'dist-public');
const SITE_URL = normalizeSiteUrl(process.env.VOLLEYSCORE_SITE_URL);
/** Link preview image (public/og-image.jpg). */
const PREVIEW_IMAGE = { file: 'og-image.jpg', width: 1200, height: 630 };
/** Tags of index.html that each page replaces with its own. */
const SEO_BLOCK = /<!-- seo -->[\s\S]*?<!-- \/seo -->/;

type DivisionTab = keyof typeof DIVISION_TAB_SLUGS;

interface PageFile {
  file: string;
  page: SeoPage;
  /**
   * Whether the page states its canonical address. Not for the team chooser's files, which also
   * serve every team's dashboard (/{division}/equipe?equipe=…): the app sets it once it knows the team.
   */
  canonical: boolean;
}

const absoluteUrl = (relativePath: string) => new URL(relativePath, SITE_URL).href;

function escapeHtml(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeXml(text: string) {
  return escapeHtml(text).replace(/'/g, '&apos;');
}

function divisionPage(tab: DivisionTab, division: Division): SeoPage {
  return tab === 'dashboard' ? { kind: 'teams', division } : { kind: tab, division };
}

function pageFiles(bundle: AppDataBundle): PageFile[] {
  // Former tab slugs too, so that links shared before tabs were merged keep answering 200
  const tabs = [
    ...(Object.keys(DIVISION_TAB_SLUGS) as DivisionTab[]).map((tab) => ({ slug: DIVISION_TAB_SLUGS[tab], tab })),
    ...Object.entries(LEGACY_DIVISION_TAB_SLUGS).map(([slug, tab]) => ({ slug, tab })),
  ];
  // A tab without division (e.g. /classement) shows the visitor's last division, else this one
  const defaultDivision =
    bundle.divisions.find((d) => d.id === DEFAULT_DIVISION_ID) ?? bundle.divisions[0];
  return [
    { file: 'index.html', page: { kind: 'home' }, canonical: true },
    { file: '404.html', page: { kind: 'notFound' }, canonical: false },
    { file: `${ABOUT_SLUG}.html`, page: { kind: 'about' }, canonical: true },
    ...tabs.map(({ slug, tab }) => ({
      file: `${slug}.html`,
      // Like the home page, /equipe shows the team chooser to a first-time visitor
      page: tab === 'dashboard' || !defaultDivision ? { kind: 'home' as const } : divisionPage(tab, defaultDivision),
      canonical: tab !== 'dashboard',
    })),
    ...bundle.divisions.flatMap((division) => [
      { file: `${division.id}/index.html`, page: divisionPage('dashboard', division), canonical: true },
      ...tabs.map(({ slug, tab }) => ({
        file: `${division.id}/${slug}.html`,
        page: divisionPage(tab, division),
        canonical: tab !== 'dashboard',
      })),
    ]),
  ];
}

function seoBlock(meta: PageMeta, options: { canonical: boolean; noindex?: boolean; structuredData?: object }) {
  const url = options.canonical && meta.path !== undefined ? absoluteUrl(meta.path) : undefined;
  const tag = (name: string, attributes: Record<string, string | undefined>) =>
    `<${name} ${Object.entries(attributes)
      .map(([key, value]) => `${key}="${escapeHtml(value ?? '')}"`)
      .join(' ')} />`;
  const lines = [
    `<title>${escapeHtml(meta.title)}</title>`,
    tag('meta', { name: 'description', content: meta.description }),
    tag('meta', { name: 'keywords', content: meta.keywords.join(', ') }),
    options.noindex && tag('meta', { name: 'robots', content: 'noindex' }),
    url && tag('link', { rel: 'canonical', href: url }),
    tag('meta', { property: 'og:type', content: 'website' }),
    tag('meta', { property: 'og:site_name', content: SITE_NAME }),
    tag('meta', { property: 'og:locale', content: 'fr_CA' }),
    tag('meta', { property: 'og:title', content: meta.title }),
    tag('meta', { property: 'og:description', content: meta.description }),
    url && tag('meta', { property: 'og:url', content: url }),
    tag('meta', { property: 'og:image', content: absoluteUrl(PREVIEW_IMAGE.file) }),
    tag('meta', { property: 'og:image:width', content: String(PREVIEW_IMAGE.width) }),
    tag('meta', { property: 'og:image:height', content: String(PREVIEW_IMAGE.height) }),
    tag('meta', { property: 'og:image:alt', content: `${SITE_NAME} : résultats, classements et horaires du volleyball scolaire` }),
    tag('meta', { name: 'twitter:card', content: 'summary_large_image' }),
    options.structuredData &&
      `<script type="application/ld+json">${JSON.stringify(options.structuredData).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean);
  return `<!-- seo -->\n    ${lines.join('\n    ')}\n    <!-- /seo -->`;
}

/** The site's name for search results (https://developers.google.com/search/docs/appearance/site-names). */
function websiteStructuredData(home: PageMeta) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    alternateName: 'Volley des Cantons',
    url: SITE_URL,
    inLanguage: 'fr-CA',
    description: home.description,
  };
}

function sitemap(bundle: AppDataBundle) {
  const updatedAt = bundle.dataUpdatedAt ?? bundle.publishedAt;
  const lastmod = updatedAt ? new Date(updatedAt).toISOString() : undefined;
  const divisionIds = new Set(bundle.divisions.map((d) => d.id));
  // Pages whose content changes with the results carry the data's date
  const entries: { path: string; lastmod?: string }[] = [
    { path: '' },
    { path: ABOUT_SLUG },
    ...bundle.divisions.flatMap((division) => [
      { path: divisionTabPath(division.id, 'dashboard') },
      { path: divisionTabPath(division.id, 'standings'), lastmod },
      { path: divisionTabPath(division.id, 'tournaments'), lastmod },
    ]),
    ...bundle.teams
      .filter((team) => divisionIds.has(team.divisionId))
      .map((team) => ({ path: divisionTabPath(team.divisionId, 'dashboard', team.id), lastmod })),
  ];
  const urls = entries.map(
    (entry) =>
      `  <url><loc>${escapeXml(absoluteUrl(entry.path))}</loc>${
        entry.lastmod ? `<lastmod>${entry.lastmod}</lastmod>` : ''
      }</url>`
  );
  return {
    count: entries.length,
    xml: [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls,
      '</urlset>',
      '',
    ].join('\n'),
  };
}

async function main() {
  const indexFile = path.join(OUT_DIR, 'index.html');
  const indexHtml = await fs.readFile(indexFile, 'utf8').catch(() => {
    throw new Error(`${indexFile} introuvable : lancez d'abord « vite build --mode static ».`);
  });
  if (!SEO_BLOCK.test(indexHtml)) {
    throw new Error(`${indexFile} : balises <!-- seo --> … <!-- /seo --> introuvables (voir index.html).`);
  }

  const bundle: AppDataBundle = { ...(await getAllData()), imports: [], publishedAt: new Date().toISOString() };
  await fs.writeFile(path.join(OUT_DIR, 'data.json'), JSON.stringify(bundle));

  const pages = pageFiles(bundle);
  for (const { file, page, canonical } of pages) {
    const meta = pageMeta(page, bundle);
    const block = seoBlock(meta, {
      canonical,
      noindex: page.kind === 'notFound',
      structuredData: file === 'index.html' ? websiteStructuredData(meta) : undefined,
    });
    const target = path.join(OUT_DIR, file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, indexHtml.replace(SEO_BLOCK, () => block));
  }

  const { count: sitemapUrls, xml } = sitemap(bundle);
  await fs.writeFile(path.join(OUT_DIR, 'sitemap.xml'), xml);
  await fs.writeFile(
    path.join(OUT_DIR, 'robots.txt'),
    `User-agent: *\nAllow: /\n\nSitemap: ${absoluteUrl('sitemap.xml')}\n`
  );
  const { hostname } = new URL(SITE_URL);
  const customDomain = !hostname.endsWith('.github.io') && hostname !== 'localhost';
  if (customDomain) await fs.writeFile(path.join(OUT_DIR, 'CNAME'), `${hostname}\n`);

  const kb = Buffer.byteLength(JSON.stringify(bundle)) / 1024;
  console.log(`Site public prêt dans ${OUT_DIR} pour ${SITE_URL}${customDomain ? ' (CNAME)' : ''}`);
  console.log(`  Données : ${DATA_DIR} → data.json (${kb.toFixed(0)} Ko, ${bundle.config.seasonName})`);
  console.log(`  ${bundle.divisions.length} catégories, ${bundle.teams.length} équipes, ${pages.length} pages générées`);
  console.log(`  sitemap.xml (${sitemapUrls} adresses), robots.txt`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
