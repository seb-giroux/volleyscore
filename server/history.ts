/**
 * Version history for the data/ folder (a tiny, append-only "git" for JSON files).
 *
 * - data/history/objects/<sha256>.gz : gzipped file contents, deduplicated by hash.
 * - data/history/snapshots/<seq>-<timestamp>.json : one manifest per saved version,
 *   mapping every managed data file to its content hash.
 *
 * Every write to the data goes through `withMutation`, which serializes writes, saves the
 * state before and after the change, and rolls the files back if the change fails.
 * Restoring an old version never deletes history: it records a new "restore" version.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import type { SnapshotInfo, SnapshotKind, SnapshotStats } from '../shared/types.js';
import {
  DATA_DIR,
  fileExists,
  fromRelPath,
  listManagedFiles,
  readJson,
  removeEmptyDirs,
  writeFileAtomic,
  writeJson,
} from './fsStore.js';

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

const HISTORY_DIR = path.join(DATA_DIR, 'history');
const OBJECTS_DIR = path.join(HISTORY_DIR, 'objects');
const SNAPSHOTS_DIR = path.join(HISTORY_DIR, 'snapshots');
const MAX_SNAPSHOTS = Math.max(10, Number(process.env.VOLLEYSCORE_HISTORY_LIMIT) || 500);
const SNAPSHOT_ID_RE = /^\d{6,}-\d{8}T\d{9}Z$/;

interface SnapshotManifest extends SnapshotInfo {
  files: Record<string, string>;
}

interface CapturedState {
  files: Record<string, string>;
  contents: Map<string, Buffer>;
}

export interface SnapshotDescription {
  label: string;
  detail?: string;
  restoredFrom?: string;
}

type Describe<T> = string | SnapshotDescription | ((result: T) => string | SnapshotDescription);

const sha256 = (buf: Buffer) => crypto.createHash('sha256').update(buf).digest('hex');
const objectPath = (hash: string) => path.join(OBJECTS_DIR, `${hash}.gz`);

// --- Serialization -------------------------------------------------------------

let queue: Promise<unknown> = Promise.resolve();

function runExclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

// --- State capture / objects ----------------------------------------------------

async function captureState(): Promise<CapturedState> {
  const files: Record<string, string> = {};
  const contents = new Map<string, Buffer>();
  for (const rel of await listManagedFiles()) {
    const buf = await fs.readFile(fromRelPath(rel));
    files[rel] = sha256(buf);
    contents.set(rel, buf);
  }
  return { files, contents };
}

async function storeObjects(state: CapturedState): Promise<void> {
  for (const [rel, buf] of state.contents) {
    const target = objectPath(state.files[rel]);
    if (!(await fileExists(target))) await writeFileAtomic(target, await gzip(buf));
  }
}

async function readObject(hash: string): Promise<Buffer> {
  let buf: Buffer;
  try {
    buf = await gunzip(await fs.readFile(objectPath(hash)));
  } catch (err) {
    throw new Error(`Objet d'historique manquant ou illisible (${hash.slice(0, 12)}…) : ${String(err)}`);
  }
  if (sha256(buf) !== hash) throw new Error(`Objet d'historique corrompu (${hash.slice(0, 12)}…).`);
  return buf;
}

function sameFiles(a: Record<string, string>, b: Record<string, string>): boolean {
  const keysA = Object.keys(a);
  return keysA.length === Object.keys(b).length && keysA.every((k) => a[k] === b[k]);
}

function diffFiles(prev: Record<string, string>, next: Record<string, string>): string[] {
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  return [...keys].filter((k) => prev[k] !== next[k]).sort();
}

function parseBuffer(buf: Buffer | undefined): unknown {
  if (!buf) return undefined;
  try {
    return JSON.parse(buf.toString('utf-8'));
  } catch {
    return undefined;
  }
}

function computeStats(contents: Map<string, Buffer>): SnapshotStats {
  const index = parseBuffer(contents.get('seasons/index.json')) as
    | { activeSeasonId?: string; seasons?: Array<{ id: string; name: string }> }
    | undefined;
  const seasons = Array.isArray(index?.seasons) ? index.seasons : [];
  const active = seasons.find((s) => s.id === index?.activeSeasonId);
  // Before the multi-season layout, season files lived directly in data/.
  const prefix = active ? `seasons/${active.id}/` : '';
  const count = (rel: string) => {
    const value = parseBuffer(contents.get(rel));
    return Array.isArray(value) ? value.length : 0;
  };
  return {
    seasonId: active?.id,
    seasonName: active?.name,
    seasons: seasons.length || (contents.has('divisions.json') ? 1 : 0),
    schools: count('schools.json'),
    divisions: count(`${prefix}divisions.json`),
    teams: count(`${prefix}teams.json`),
    tournaments:
      count(`${prefix}tournaments.json`) +
      [...contents.keys()].filter((k) => k.startsWith(`${prefix}tournaments/`) && k.endsWith('.json')).length,
    standings: count(`${prefix}standings.json`),
  };
}

// --- Manifests -----------------------------------------------------------------

async function listManifestNames(): Promise<string[]> {
  try {
    return (await fs.readdir(SNAPSHOTS_DIR)).filter((n) => n.endsWith('.json')).sort();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
}

async function readManifest(name: string): Promise<SnapshotManifest> {
  const manifest = await readJson<SnapshotManifest | null>(path.join(SNAPSHOTS_DIR, name), null);
  if (!manifest || typeof manifest.files !== 'object') {
    throw new Error(`Version introuvable ou invalide : ${name}`);
  }
  return manifest;
}

async function latestManifest(): Promise<SnapshotManifest | undefined> {
  const names = await listManifestNames();
  for (let i = names.length - 1; i >= 0; i--) {
    try {
      return await readManifest(names[i]);
    } catch (err) {
      console.warn(`[history] Version ignorée (${names[i]}) :`, err);
    }
  }
  return undefined;
}

function toInfo(manifest: SnapshotManifest): SnapshotInfo {
  const { files: _files, ...info } = manifest;
  return info;
}

async function writeSnapshot(
  state: CapturedState,
  kind: SnapshotKind,
  description: SnapshotDescription,
  previous: SnapshotManifest | undefined
): Promise<SnapshotManifest> {
  // Objects first, manifest last: a crash in between only leaves unreferenced objects.
  await storeObjects(state);
  const names = await listManifestNames();
  const lastSeq = names.length ? Number.parseInt(names[names.length - 1], 10) || 0 : 0;
  const seq = lastSeq + 1;
  const createdAt = new Date().toISOString();
  const id = `${String(seq).padStart(6, '0')}-${createdAt.replace(/[-:.]/g, '')}`;
  const manifest: SnapshotManifest = {
    id,
    seq,
    createdAt,
    label: description.label,
    ...(description.detail ? { detail: description.detail } : {}),
    kind,
    ...(description.restoredFrom ? { restoredFrom: description.restoredFrom } : {}),
    changedFiles: diffFiles(previous?.files ?? {}, state.files),
    stats: computeStats(state.contents),
    files: state.files,
  };
  await writeJson(path.join(SNAPSHOTS_DIR, `${id}.json`), manifest);
  await prune();
  return manifest;
}

async function prune(): Promise<void> {
  const names = await listManifestNames();
  if (names.length <= MAX_SNAPSHOTS) return;
  for (const name of names.slice(0, names.length - MAX_SNAPSHOTS)) {
    await fs.rm(path.join(SNAPSHOTS_DIR, name), { force: true });
  }
  await collectGarbage();
}

async function collectGarbage(): Promise<void> {
  const referenced = new Set<string>();
  for (const name of await listManifestNames()) {
    try {
      for (const hash of Object.values((await readManifest(name)).files)) referenced.add(hash);
    } catch {
      return; // Never delete objects if a manifest cannot be read.
    }
  }
  for (const entry of await fs.readdir(OBJECTS_DIR)) {
    const hash = entry.endsWith('.gz') ? entry.slice(0, -3) : '';
    if (!referenced.has(hash)) await fs.rm(path.join(OBJECTS_DIR, entry), { force: true });
  }
}

/** Makes the data files match `files` exactly; every content is loaded and verified before any write. */
async function applyFiles(
  files: Record<string, string>,
  load: (rel: string, hash: string) => Promise<Buffer>
): Promise<void> {
  const buffers = new Map<string, Buffer>();
  for (const [rel, hash] of Object.entries(files)) buffers.set(rel, await load(rel, hash));

  const existing = await listManagedFiles();
  for (const [rel, buf] of buffers) {
    const abs = fromRelPath(rel);
    let unchanged = false;
    try {
      unchanged = sha256(await fs.readFile(abs)) === files[rel];
    } catch {
      unchanged = false;
    }
    if (!unchanged) await writeFileAtomic(abs, buf);
  }
  for (const rel of existing) {
    if (!(rel in files)) await fs.rm(fromRelPath(rel), { force: true });
  }
  await removeEmptyDirs(DATA_DIR);
}

function describe<T>(d: Describe<T>, result: T): SnapshotDescription {
  const value = typeof d === 'function' ? d(result) : d;
  return typeof value === 'string' ? { label: value } : value;
}

// --- Public API ----------------------------------------------------------------

/**
 * Runs a data change as a transaction:
 *  1. waits for any other change to finish (one writer at a time);
 *  2. records the current state if it is not in the history yet (first run, or files edited by hand);
 *  3. runs `fn`; if it throws, every data file is put back as it was;
 *  4. records the new state as a version (skipped when nothing changed, unless `force`).
 */
export function withMutation<T>(
  description: Describe<T>,
  kind: SnapshotKind,
  fn: () => Promise<T>,
  options: { force?: boolean } = {}
): Promise<T> {
  return runMutation(description, kind, fn, options).then((r) => r.result);
}

function runMutation<T>(
  description: Describe<T>,
  kind: SnapshotKind,
  fn: () => Promise<T>,
  options: { force?: boolean }
): Promise<{ result: T; snapshot?: SnapshotManifest }> {
  return runExclusive(async () => {
    const before = await captureState();
    let base = await latestManifest();
    if (!base) {
      base = await writeSnapshot(before, 'initial', { label: 'État initial des données' }, undefined);
    } else if (!sameFiles(base.files, before.files)) {
      base = await writeSnapshot(
        before,
        'external',
        {
          label: 'Modifications externes détectées',
          detail: "Fichiers modifiés hors de l'application (éditeur, Git, copie…) avant l'opération suivante.",
        },
        base
      );
    }

    let result: T;
    try {
      result = await fn();
    } catch (err) {
      try {
        await applyFiles(before.files, async (rel) => before.contents.get(rel)!);
      } catch (rollbackErr) {
        console.error('[history] Échec de la remise en état après erreur :', rollbackErr);
      }
      throw err;
    }

    const after = await captureState();
    let snapshot: SnapshotManifest | undefined;
    if (options.force || !sameFiles(base.files, after.files)) {
      snapshot = await writeSnapshot(after, kind, describe(description, result), base);
    }
    return { result, snapshot };
  });
}

/** Accepts a full version id or a version number ("42" or "#42"). */
export async function resolveSnapshotId(ref: string): Promise<string> {
  const trimmed = ref.trim();
  const names = await listManifestNames();
  if (SNAPSHOT_ID_RE.test(trimmed) && names.includes(`${trimmed}.json`)) return trimmed;
  const seqMatch = trimmed.match(/^#?(\d+)$/);
  if (seqMatch) {
    const prefix = `${String(Number(seqMatch[1])).padStart(6, '0')}-`;
    const name = names.find((n) => n.startsWith(prefix));
    if (name) return name.slice(0, -'.json'.length);
  }
  throw new Error(`Version introuvable : ${ref}`);
}

export async function getSnapshot(id: string): Promise<SnapshotInfo> {
  return toInfo(await readManifest(`${await resolveSnapshotId(id)}.json`));
}

export async function listSnapshots(): Promise<SnapshotInfo[]> {
  const result: SnapshotInfo[] = [];
  for (const name of (await listManifestNames()).reverse()) {
    try {
      result.push(toInfo(await readManifest(name)));
    } catch (err) {
      console.warn(`[history] Version ignorée (${name}) :`, err);
    }
  }
  return result;
}

/**
 * Overwrites the data files with the content of a saved version.
 * Must be called inside `withMutation` (which records the state before and after).
 */
export async function applySnapshot(ref: string): Promise<SnapshotInfo> {
  const manifest = await readManifest(`${await resolveSnapshotId(ref)}.json`);
  await applyFiles(manifest.files, (_rel, hash) => readObject(hash));
  return toInfo(manifest);
}

/** Saves the current state as a named version, even if nothing changed since the last one. */
export async function createCheckpoint(label: string): Promise<SnapshotInfo> {
  const { snapshot } = await runMutation(label, 'manual', async () => undefined, { force: true });
  return toInfo(snapshot!);
}

/** Data files that differ from the latest saved version (edited by hand, Git checkout…). */
export function getUnrecordedChanges(): Promise<string[]> {
  return runExclusive(async () => {
    const [state, latest] = await Promise.all([captureState(), latestManifest()]);
    return diffFiles(latest?.files ?? {}, state.files);
  });
}
