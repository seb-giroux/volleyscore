import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const DATA_DIR = path.resolve(process.env.VOLLEYSCORE_DATA_DIR || path.join(process.cwd(), 'data'));

/** Thrown when a data file exists but cannot be parsed: never silently replaced by a default. */
export class DataFileError extends Error {
  constructor(public readonly filePath: string, cause: unknown) {
    super(
      `Fichier de données illisible : ${path.relative(DATA_DIR, filePath) || filePath} (${
        cause instanceof Error ? cause.message : String(cause)
      }). Restaurez une version précédente (Admin › Données ou « npm run data -- list »).`
    );
    this.name = 'DataFileError';
  }
}

function isErrnoException(err: unknown, code: string): boolean {
  return typeof err === 'object' && err !== null && (err as NodeJS.ErrnoException).code === code;
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** Reads a JSON file. Missing file → fallback; unreadable/corrupt file → DataFileError. */
export async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  let raw: string;
  try {
    raw = await fs.readFile(filePath, 'utf-8');
  } catch (err) {
    if (isErrnoException(err, 'ENOENT')) return fallback;
    throw new DataFileError(filePath, err);
  }
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    throw new DataFileError(filePath, err);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** On Windows, antivirus/indexers can briefly lock files: retry transient rename failures. */
async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (err) {
      const transient = ['EPERM', 'EBUSY', 'EACCES'].some((c) => isErrnoException(err, c));
      if (!transient || attempt >= 6) throw err;
      await sleep(25 * 2 ** attempt);
    }
  }
}

/** Crash-safe write: temp file + fsync + atomic rename. */
export async function writeFileAtomic(filePath: string, content: string | Buffer): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const handle = await fs.open(tmpPath, 'w');
  try {
    await handle.writeFile(content);
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await renameWithRetry(tmpPath, filePath);
  } catch (err) {
    await fs.rm(tmpPath, { force: true });
    throw err;
  }
}

export async function writeJson<T>(filePath: string, data: T): Promise<void> {
  await writeFileAtomic(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

export function toRelPath(absPath: string): string {
  return path.relative(DATA_DIR, absPath).split(path.sep).join('/');
}

export function fromRelPath(relPath: string): string {
  const abs = path.resolve(DATA_DIR, ...relPath.split('/'));
  if (abs !== DATA_DIR && !abs.startsWith(DATA_DIR + path.sep)) {
    throw new Error(`Chemin de données invalide : ${relPath}`);
  }
  return abs;
}

/**
 * Files covered by the version history: every *.json under data/ except the
 * private config (admin PIN) and the history store itself.
 */
export function isManagedRelPath(relPath: string): boolean {
  return (
    relPath.endsWith('.json') &&
    relPath !== 'config.json' &&
    !relPath.startsWith('history/') &&
    !relPath.split('/').some((part) => part.startsWith('.'))
  );
}

export async function listManagedFiles(): Promise<string[]> {
  const result: string[] = [];
  async function walk(dir: string) {
    let entries: import('node:fs').Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (err) {
      if (isErrnoException(err, 'ENOENT')) return;
      throw err;
    }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      const rel = toRelPath(abs);
      if (entry.isDirectory()) {
        if (rel === 'history' || entry.name.startsWith('.')) continue;
        await walk(abs);
      } else if (entry.isFile() && isManagedRelPath(rel)) {
        result.push(rel);
      }
    }
  }
  await walk(DATA_DIR);
  return result.sort();
}

/** Removes empty directories left under data/ (e.g. after restoring a version without a season). */
export async function removeEmptyDirs(dir: string): Promise<void> {
  let entries: import('node:fs').Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name !== 'history') {
      const sub = path.join(dir, entry.name);
      await removeEmptyDirs(sub);
      if ((await fs.readdir(sub)).length === 0) await fs.rmdir(sub);
    }
  }
}
