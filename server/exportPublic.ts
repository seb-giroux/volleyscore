/**
 * Completes the public static site built by `vite build --mode static` (dist-public/):
 *   - data.json: what /api/data returns, without the admin-only import log;
 *   - one HTML entry per division/tab and for the "À propos" page so shared links answer 200 on
 *     hosts without SPA rewrites (GitHub Pages serves /a/b from a/b.html), plus 404.html as the
 *     fallback for other paths.
 * Read-only on data/.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { ABOUT_SLUG, DIVISION_TAB_SLUGS, LEGACY_DIVISION_TAB_SLUGS } from '../shared/routes.js';
import type { AppDataBundle } from '../shared/types.js';
import { DATA_DIR } from './fsStore.js';
import { getAllData } from './store.js';

const OUT_DIR = path.resolve(process.argv[2] || 'dist-public');

async function main() {
  const indexFile = path.join(OUT_DIR, 'index.html');
  const indexHtml = await fs.readFile(indexFile, 'utf8').catch(() => {
    throw new Error(`${indexFile} introuvable : lancez d'abord « vite build --mode static ».`);
  });

  const bundle: AppDataBundle = { ...(await getAllData()), imports: [], publishedAt: new Date().toISOString() };
  await fs.writeFile(path.join(OUT_DIR, 'data.json'), JSON.stringify(bundle));

  // Former tab slugs too, so that links shared before tabs were merged keep answering 200
  const tabSlugs = [...Object.values(DIVISION_TAB_SLUGS), ...Object.keys(LEGACY_DIVISION_TAB_SLUGS)];
  const pages = [
    '404.html',
    `${ABOUT_SLUG}.html`,
    ...tabSlugs.map((slug) => `${slug}.html`),
    ...bundle.divisions.flatMap((division) => [
      `${division.id}/index.html`,
      ...tabSlugs.map((slug) => `${division.id}/${slug}.html`),
    ]),
  ];
  for (const page of pages) {
    const file = path.join(OUT_DIR, page);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, indexHtml);
  }

  const kb = Buffer.byteLength(JSON.stringify(bundle)) / 1024;
  console.log(`Site public prêt dans ${OUT_DIR}`);
  console.log(`  Données : ${DATA_DIR} → data.json (${kb.toFixed(0)} Ko, ${bundle.config.seasonName})`);
  console.log(`  ${bundle.divisions.length} catégories, ${bundle.teams.length} équipes, ${pages.length} pages générées`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
