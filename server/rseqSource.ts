/**
 * Finds the tournament results and standings PDFs published by RSEQ Cantons-de-l'Est.
 *
 * The volleyball page only links the latest files, but every upload stays in the WordPress media
 * library, which is listed through the public REST API (wp-json/wp/v2/media). File names follow
 *   uploads/{YYYY}/{MM}/Resultats-{CODE}[-N1]-{day}-{month}.pdf
 *   uploads/{YYYY}/{MM}/{CODE}[-N1]-Classement-apres-{N}{er|e}-tournoi.pdf
 * ({YYYY}/{MM} is the upload month) with variations (Resultat-, "dec"/"decembre", JFD4N1, "-1"
 * duplicates, "-V2" corrections, no date). When the API is unavailable, URLs are guessed from the
 * calendar of each division instead.
 */
import type {
  Division,
  DivisionStandings,
  RemoteFile,
  RemoteMissingTournament,
  RemoteScan,
  TournamentResult,
} from '../shared/types.js';
import { stripAccents } from '../shared/normalize.js';

export const RSEQ_BASE_URL = (process.env.RSEQ_BASE_URL || 'https://ce.rseq.ca').replace(/\/+$/, '');
const REQUEST_TIMEOUT_MS = 20_000;

interface MediaItem {
  url: string;
  fileName: string;
  uploadedAt: string;
}

const MONTHS: Array<[RegExp, number]> = [
  [/^janv?/, 1],
  [/^f[eé]v/, 2],
  [/^mars?/, 3],
  [/^avr/, 4],
  [/^mai/, 5],
  [/^juin/, 6],
  [/^juil/, 7],
  [/^ao[uû]/, 8],
  [/^sept?/, 9],
  [/^oct/, 10],
  [/^nov/, 11],
  [/^d[eé]c/, 12],
];

const SHORT_MONTHS = ['jan', 'fev', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];
const LONG_MONTHS = [
  'janvier',
  'fevrier',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'aout',
  'septembre',
  'octobre',
  'novembre',
  'decembre',
];

const FILE_RE =
  /^Resultats?[-_ ]*([ABCJ])([FM])[-_ ]*D(\d)(?:[-_ ]*N(\d))?(?:[-_ ]+(\d{1,2})[-_ ]*([a-zéû]+))?/i;

const STANDINGS_FILE_RE =
  /^([ABCJ])([FM])[-_ ]*D(\d)(?:[-_ ]*N(\d))?[-_ ]+Classement[-_ ]+apr[eè]s[-_ ]+(?:le[-_ ]+)?(\d{1,2})[-_ ]*(?:er|re|e|[eè]me)?[-_ ]+tournoi/i;

/** "CFD4-N1" for cadet-feminin-d4-niveau-1, as used in RSEQ file names. */
export function divisionCode(division: Pick<Division, 'level' | 'gender' | 'divisionLabel'>): string {
  const level = stripAccents(division.level).charAt(0).toUpperCase();
  const gender = stripAccents(division.gender).charAt(0).toUpperCase();
  const div = division.divisionLabel.match(/D\d/i)?.[0].toUpperCase() ?? 'D3';
  const niveau = division.divisionLabel.match(/niveau\s*(\d)/i)?.[1];
  return `${level}${gender}${div}${niveau ? `-N${niveau}` : ''}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

const fileCode = (m: RegExpMatchArray) => `${m[1]}${m[2]}D${m[3]}${m[4] ? `-N${m[4]}` : ''}`.toUpperCase();

/** "Classement après 1er tournoi", "Classement après 3e tournoi" (as printed in RSEQ standings). */
export function standingsLabel(tournamentNumber: number): string {
  return `Classement après ${tournamentNumber === 1 ? '1er' : `${tournamentNumber}e`} tournoi`;
}

export const standingsTargetId = (divisionId: string, tournamentNumber: number) =>
  `${divisionId}#${tournamentNumber}`;

/** Whether the games of the first tournament count in the standings (format of the division). */
function firstTournamentCounts(division: Division): boolean {
  return !/ne\s+comptent?\s+pas/i.test(division.format.firstTournamentRule ?? '');
}

function parseResultsFileName(fileName: string, uploadedAt: string): { code: string; date?: string } | undefined {
  const m = fileName.match(FILE_RE);
  if (!m) return undefined;
  const code = fileCode(m);
  if (!m[5] || !m[6]) return { code };
  const monthWord = stripAccents(m[6].toLowerCase());
  const month = MONTHS.find(([re]) => re.test(monthWord))?.[1];
  const day = Number(m[5]);
  if (!month || day < 1 || day > 31) return { code };
  const upload = new Date(uploadedAt);
  // Results are uploaded after the tournament: a December file uploaded in January is from last year
  const year = month > upload.getMonth() + 1 ? upload.getFullYear() - 1 : upload.getFullYear();
  return { code, date: `${year}-${pad(month)}-${pad(day)}` };
}

/** "BFD4-N1-Classement-apres-3e-tournoi-1.pdf" → { code: "BFD4-N1", tournamentNumber: 3 } */
export function parseStandingsFileName(fileName: string): { code: string; tournamentNumber: number } | undefined {
  const m = fileName.match(STANDINGS_FILE_RE);
  const tournamentNumber = Number(m?.[5]);
  if (!m || !tournamentNumber) return undefined;
  return { code: fileCode(m), tournamentNumber };
}

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
}

async function listMediaLibrary(after: string): Promise<MediaItem[]> {
  const items: MediaItem[] = [];
  for (let page = 1; page <= 50; page++) {
    const url =
      `${RSEQ_BASE_URL}/wp-json/wp/v2/media/?per_page=100&page=${page}` +
      `&after=${encodeURIComponent(after)}&orderby=date&order=desc&_fields=source_url,date_gmt`;
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } });
    // WordPress answers 400 for a page past the end
    if (res.status === 400 && page > 1) break;
    if (!res.ok) throw new Error(`HTTP ${res.status} sur la médiathèque RSEQ`);
    const batch = (await res.json()) as Array<{ source_url?: string; date_gmt?: string }>;
    if (!Array.isArray(batch)) throw new Error('Réponse inattendue de la médiathèque RSEQ');
    for (const it of batch) {
      if (!it.source_url || !it.date_gmt) continue;
      items.push({
        url: it.source_url,
        fileName: decodeURIComponent(it.source_url.split('/').pop() ?? ''),
        uploadedAt: new Date(`${it.date_gmt}Z`).toISOString(),
      });
    }
    const totalPages = Number(res.headers.get('x-wp-totalpages') || '0');
    if (batch.length < 100 || (totalPages && page >= totalPages)) break;
  }
  return items;
}

async function pdfExists(url: string): Promise<boolean> {
  try {
    // Missing uploads redirect to the home page instead of answering 404
    const res = await fetchWithTimeout(url, { method: 'HEAD', redirect: 'manual' });
    return res.status === 200 && (res.headers.get('content-type') || '').includes('pdf');
  } catch {
    return false;
  }
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i]);
      }
    })
  );
  return results;
}

/** Upload folders where a file about a tournament can be: its month and the next one. */
function uploadFolders(date: string): string[] {
  const [y, m] = date.split('-').map(Number);
  return [`${y}/${pad(m)}`, m === 12 ? `${y + 1}/01` : `${y}/${pad(m + 1)}`];
}

/** First existing PDF among the candidate names, folder by folder. */
async function findFirstPdf(folders: string[], fileNames: string[]): Promise<MediaItem | undefined> {
  for (const folder of folders) {
    for (const fileName of fileNames) {
      const url = `${RSEQ_BASE_URL}/wp-content/uploads/${folder}/${fileName}`;
      if (await pdfExists(url)) {
        // The real upload date is unknown: the end of the folder's month keeps the ordering sane
        const [fy, fm] = folder.split('/').map(Number);
        return { url, fileName, uploadedAt: new Date(Date.UTC(fy, fm, 0)).toISOString() };
      }
    }
  }
  return undefined;
}

/** Guesses the URL of each past tournament's results from its date (fallback when the API is down). */
async function probeResultUrls(divisions: Division[], today: string): Promise<MediaItem[]> {
  const targets = divisions.flatMap((d) =>
    d.schedule.filter((ev) => ev.date && ev.date < today).map((ev) => ({ code: divisionCode(d), date: ev.date }))
  );
  const found = await mapLimit(targets, 6, ({ code, date }) => {
    const [, m, d] = date.split('-').map(Number);
    const fileNames = ['Resultats', 'Resultat'].flatMap((prefix) =>
      [SHORT_MONTHS[m - 1], LONG_MONTHS[m - 1]].flatMap((month) =>
        ['-V2', '', '-1'].map((suffix) => `${prefix}-${code}-${d}-${month}${suffix}.pdf`)
      )
    );
    return findFirstPdf(uploadFolders(date), fileNames);
  });
  return found.filter((f): f is MediaItem => f !== undefined);
}

/** Guesses the URL of the standings published after each past tournament (fallback when the API is down). */
async function probeStandingsUrls(divisions: Division[], today: string): Promise<MediaItem[]> {
  const targets = divisions.flatMap((d) =>
    d.schedule
      .filter(
        (ev) =>
          ev.date &&
          ev.date < today &&
          !ev.isCRS &&
          ev.tournamentNumber &&
          (ev.tournamentNumber > 1 || firstTournamentCounts(d))
      )
      .map((ev) => ({ code: divisionCode(d), date: ev.date, n: ev.tournamentNumber as number }))
  );
  const found = await mapLimit(targets, 6, ({ code, date, n }) => {
    // "JFD4-N1" is sometimes written "JFD4N1"
    const codes = code.includes('-N') ? [code, code.replace('-N', 'N')] : [code];
    const ordinal = n === 1 ? '1er' : `${n}e`;
    const fileNames = codes.flatMap((c) =>
      ['-V2', '-1', ''].map((suffix) => `${c}-Classement-apres-${ordinal}-tournoi${suffix}.pdf`)
    );
    return findFirstPdf(uploadFolders(date), fileNames);
  });
  return found.filter((f): f is MediaItem => f !== undefined);
}

function seasonStart(divisions: Division[], today: string): string {
  const dates = divisions.flatMap((d) => d.schedule.map((ev) => ev.date)).filter(Boolean).sort();
  const base = dates[0] ? new Date(`${dates[0]}T00:00:00Z`) : new Date(`${today.slice(0, 4)}-08-01T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() - 45);
  return base.toISOString().slice(0, 19);
}

interface StoredSource {
  sourceUrl?: string;
  sourceFile?: string;
  sourceUploadedAt?: string;
}

function resultsFile(item: MediaItem, byCode: Map<string, Division>): RemoteFile | undefined {
  const parsed = parseResultsFileName(item.fileName, item.uploadedAt);
  if (!parsed) return undefined;
  const division = byCode.get(parsed.code);
  const uploadDay = item.uploadedAt.slice(0, 10);
  let date = parsed.date;
  // No date in the name: the last tournament of the division played before the upload
  if (!date && division) {
    date = division.schedule
      .map((ev) => ev.date)
      .filter((d) => d && d <= uploadDay)
      .sort()
      .pop();
  }
  const event = division?.schedule.find((ev) => ev.date === date);
  return {
    kind: 'results',
    url: item.url,
    fileName: item.fileName,
    uploadedAt: item.uploadedAt,
    divisionCode: parsed.code,
    divisionId: division?.id,
    divisionName: division?.name,
    date,
    tournamentNumber: event?.tournamentNumber,
    targetId: division && date ? `${division.id}__${date}` : undefined,
    status: division && date ? 'new' : 'unmatched',
  };
}

function standingsFile(item: MediaItem, byCode: Map<string, Division>): RemoteFile | undefined {
  const parsed = parseStandingsFileName(item.fileName);
  if (!parsed) return undefined;
  const division = byCode.get(parsed.code);
  const event = division?.schedule.find((ev) => !ev.isCRS && ev.tournamentNumber === parsed.tournamentNumber);
  return {
    kind: 'standings',
    url: item.url,
    fileName: item.fileName,
    uploadedAt: item.uploadedAt,
    divisionCode: parsed.code,
    divisionId: division?.id,
    divisionName: division?.name,
    date: event?.date || undefined,
    tournamentNumber: parsed.tournamentNumber,
    targetId: division ? standingsTargetId(division.id, parsed.tournamentNumber) : undefined,
    status: division ? 'new' : 'unmatched',
  };
}

/**
 * Sets the status of files sorted newest upload first: the first file seen for a target is the one
 * to import, older ones are "superseded". Returns the targets that have at least one file.
 */
function assignStatuses(files: RemoteFile[], stored: Map<string, StoredSource>): Set<string> {
  const seen = new Set<string>();
  for (const file of files) {
    if (!file.targetId) continue;
    const current = stored.get(file.targetId);
    if (current) file.currentSource = current.sourceUrl || current.sourceFile;
    if (seen.has(file.targetId)) {
      file.status = current?.sourceUrl === file.url ? 'imported' : 'superseded';
      continue;
    }
    seen.add(file.targetId);
    if (!current) {
      file.status = 'new';
    } else if (
      current.sourceUrl === file.url ||
      (!current.sourceUrl && current.sourceFile === file.fileName) ||
      (current.sourceUploadedAt && current.sourceUploadedAt >= file.uploadedAt)
    ) {
      file.status = 'imported';
    } else {
      file.status = 'update';
    }
  }
  return seen;
}

/**
 * Lists the results and standings PDFs of the season and compares them with the stored data.
 * Only the most recent file of a tournament (or of a division's standings after a given tournament)
 * can be imported; older ones are "superseded".
 */
export async function scanRemoteFiles(
  divisions: Division[],
  tournaments: TournamentResult[],
  standings: DivisionStandings[],
  now = new Date()
): Promise<RemoteScan> {
  const today = now.toISOString().slice(0, 10);
  const warnings: string[] = [];
  let method: RemoteScan['method'] = 'media-api';
  let media: MediaItem[];
  try {
    media = await listMediaLibrary(seasonStart(divisions, today));
  } catch (err) {
    warnings.push(
      `Médiathèque RSEQ inaccessible (${err instanceof Error ? err.message : String(err)}) : adresses déduites du calendrier.`
    );
    method = 'url-probe';
    const [results, standingsItems] = await Promise.all([
      probeResultUrls(divisions, today),
      probeStandingsUrls(divisions, today),
    ]);
    media = [...results, ...standingsItems];
  }

  const byCode = new Map(divisions.map((d) => [divisionCode(d), d]));
  const files: RemoteFile[] = [];
  for (const item of media) {
    if (!/\.pdf$/i.test(item.fileName)) continue;
    const file = resultsFile(item, byCode) ?? standingsFile(item, byCode);
    if (file) files.push(file);
  }
  files.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt) || b.fileName.localeCompare(a.fileName));

  const storedResults = new Map<string, StoredSource>(tournaments.map((t) => [t.id, t]));
  const storedStandings = new Map<string, StoredSource>(
    standings.map((s) => [standingsTargetId(s.divisionId, s.tournamentNumber), s])
  );
  const seenResults = assignStatuses(
    files.filter((f) => f.kind === 'results'),
    storedResults
  );
  const standingsFiles = files.filter((f) => f.kind === 'standings');
  assignStatuses(standingsFiles, storedStandings);

  const missing: RemoteMissingTournament[] = [];
  const missingStandings: RemoteMissingTournament[] = [];
  for (const d of divisions) {
    for (const ev of d.schedule) {
      if (!ev.date || ev.date >= today) continue;
      const id = `${d.id}__${ev.date}`;
      if (!seenResults.has(id) && !storedResults.has(id)) {
        missing.push({ divisionId: d.id, divisionName: d.name, date: ev.date, tournamentNumber: ev.tournamentNumber });
      }
    }

    // Standings are cumulative: only the ones after the last played tournament matter
    const last = d.schedule
      .filter((ev) => ev.date && ev.date < today && !ev.isCRS && ev.tournamentNumber)
      .sort((a, b) => (a.tournamentNumber ?? 0) - (b.tournamentNumber ?? 0))
      .pop();
    const lastNumber = last?.tournamentNumber;
    if (!last || !lastNumber || (lastNumber === 1 && !firstTournamentCounts(d))) continue;
    const published = [
      ...standingsFiles.filter((f) => f.divisionId === d.id).map((f) => f.tournamentNumber ?? 0),
      ...standings.filter((s) => s.divisionId === d.id).map((s) => s.tournamentNumber),
    ];
    if (!published.some((n) => n >= lastNumber)) {
      missingStandings.push({ divisionId: d.id, divisionName: d.name, date: last.date, tournamentNumber: lastNumber });
    }
  }
  const byDateDesc = (a: RemoteMissingTournament, b: RemoteMissingTournament) =>
    b.date.localeCompare(a.date) || a.divisionName.localeCompare(b.divisionName, 'fr');
  missing.sort(byDateDesc);
  missingStandings.sort(byDateDesc);

  return { checkedAt: now.toISOString(), method, warnings, files, missing, missingStandings };
}

/** Only files from the RSEQ uploads folder can be downloaded through the server. */
export function assertRseqUploadUrl(url: unknown): string {
  if (typeof url !== 'string') throw new Error('Adresse de fichier manquante.');
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Adresse invalide : ${url}`);
  }
  const base = new URL(RSEQ_BASE_URL);
  if (
    parsed.origin !== base.origin ||
    !parsed.pathname.startsWith('/wp-content/uploads/') ||
    !/\.pdf$/i.test(parsed.pathname)
  ) {
    throw new Error(`Seuls les PDF publiés sur ${base.host} peuvent être importés.`);
  }
  return parsed.toString();
}

export async function downloadPdf(url: string): Promise<Uint8Array> {
  const res = await fetchWithTimeout(assertRseqUploadUrl(url), { redirect: 'manual' });
  if (res.status !== 200) throw new Error(`Fichier introuvable sur le site RSEQ (HTTP ${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}
