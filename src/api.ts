import type {
  AppDataBundle,
  ParsedPdfPayload,
  PublicConfig,
  RemoteImportOutcome,
  RemoteResultsScan,
  School,
  SeasonSummary,
  SnapshotInfo,
  Team,
} from '../shared/types.js';
import { IS_STATIC_SITE } from './site.js';

const TOKEN_KEY = 'volleyscore_admin_token';

export function getStoredToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token: string) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

function adminHeaders(): Record<string, string> {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function handleJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  let json: any = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(text || `Erreur HTTP ${res.status}`);
  }
  if (!res.ok) {
    throw new Error(json.error || `Erreur HTTP ${res.status}`);
  }
  return json as T;
}

export async function fetchAppData(): Promise<AppDataBundle> {
  const res = IS_STATIC_SITE
    ? await fetch(`${import.meta.env.BASE_URL}data.json`, { cache: 'no-cache' })
    : await fetch('/api/data');
  return handleJson<AppDataBundle>(res);
}

export async function adminLogin(pin: string): Promise<string> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  const data = await handleJson<{ token: string }>(res);
  setStoredToken(data.token);
  return data.token;
}

export async function adminVerify(): Promise<boolean> {
  const token = getStoredToken();
  if (!token) return false;
  const res = await fetch('/api/admin/verify', { headers: adminHeaders() });
  if (!res.ok) {
    setStoredToken('');
    return false;
  }
  return true;
}

export async function adminLogout(): Promise<void> {
  const token = getStoredToken();
  if (token) {
    await fetch('/api/admin/logout', { method: 'POST', headers: adminHeaders() }).catch(() => {});
  }
  setStoredToken('');
}

export async function parsePdfFile(
  file: File,
  type?: 'calendar' | 'standings' | 'results' | ''
): Promise<ParsedPdfPayload> {
  const form = new FormData();
  form.append('file', file);
  if (type) form.append('type', type);
  const res = await fetch('/api/admin/parse-pdf', {
    method: 'POST',
    headers: adminHeaders(),
    body: form,
  });
  return handleJson<ParsedPdfPayload>(res);
}

export async function commitImport(
  payload: ParsedPdfPayload
): Promise<{ summary: string; data: AppDataBundle }> {
  const res = await fetch('/api/admin/commit-import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify(payload),
  });
  return handleJson<{ summary: string; data: AppDataBundle }>(res);
}

export async function saveSchoolApi(school: Partial<School>): Promise<{ school: School; schools: School[] }> {
  const res = await fetch('/api/admin/schools', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify(school),
  });
  return handleJson(res);
}

export async function deleteSchoolApi(id: string): Promise<{ schools: School[] }> {
  const res = await fetch(`/api/admin/schools/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  return handleJson(res);
}

export async function saveTeamApi(team: Partial<Team>): Promise<{ team: Team; teams: Team[] }> {
  const res = await fetch('/api/admin/teams', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify(team),
  });
  return handleJson(res);
}

export async function mergeTeamsApi(
  sourceId: string,
  targetId: string
): Promise<{ team: Team; data: AppDataBundle }> {
  const res = await fetch('/api/admin/teams/merge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify({ sourceId, targetId }),
  });
  return handleJson(res);
}

export async function deleteTournamentApi(id: string): Promise<void> {
  const res = await fetch(`/api/admin/tournaments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  await handleJson(res);
}

export async function updateConfigApi(body: {
  regionName?: string;
  newPin?: string;
}): Promise<{ config: PublicConfig }> {
  const res = await fetch('/api/admin/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify(body),
  });
  return handleJson(res);
}

async function adminRequest<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? adminHeaders() : { 'Content-Type': 'application/json', ...adminHeaders() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return handleJson<T>(res);
}

type SeasonsResponse = { seasons: SeasonSummary[]; data: AppDataBundle };

export async function fetchSeasonsApi(): Promise<SeasonSummary[]> {
  return (await adminRequest<{ seasons: SeasonSummary[] }>('GET', '/api/admin/seasons')).seasons;
}

export function createSeasonApi(name: string): Promise<SeasonsResponse> {
  return adminRequest('POST', '/api/admin/seasons', { name });
}

export function renameSeasonApi(id: string, name: string): Promise<SeasonsResponse> {
  return adminRequest('PUT', `/api/admin/seasons/${encodeURIComponent(id)}`, { name });
}

export function activateSeasonApi(id: string): Promise<SeasonsResponse> {
  return adminRequest('POST', `/api/admin/seasons/${encodeURIComponent(id)}/activate`);
}

export function deleteSeasonApi(id: string): Promise<SeasonsResponse> {
  return adminRequest('DELETE', `/api/admin/seasons/${encodeURIComponent(id)}`);
}

export interface HistoryListing {
  snapshots: SnapshotInfo[];
  /** Data files changed since the latest version (recorded automatically before the next change). */
  unrecordedChanges: string[];
}

export function fetchHistoryApi(): Promise<HistoryListing> {
  return adminRequest('GET', '/api/admin/history');
}

export function createCheckpointApi(
  label: string
): Promise<{ snapshot: SnapshotInfo; snapshots: SnapshotInfo[] }> {
  return adminRequest('POST', '/api/admin/history', { label });
}

export function restoreVersionApi(
  id: string
): Promise<{ restored: SnapshotInfo; data: AppDataBundle; snapshots: SnapshotInfo[] }> {
  return adminRequest('POST', `/api/admin/history/${encodeURIComponent(id)}/restore`);
}

export function scanRseqResultsApi(): Promise<RemoteResultsScan> {
  return adminRequest('GET', '/api/admin/rseq/results');
}

export function parseRseqResultApi(url: string): Promise<ParsedPdfPayload> {
  return adminRequest('POST', '/api/admin/rseq/parse', { url });
}

export function importRseqResultsApi(
  urls: string[]
): Promise<{ outcomes: RemoteImportOutcome[]; data: AppDataBundle }> {
  return adminRequest('POST', '/api/admin/rseq/import', { urls });
}