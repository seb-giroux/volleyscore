/**
 * Unattended check for new RSEQ PDFs (`npm run data -- check`): lists the files the admin would
 * preselect for import and, with `--issue` (GitHub Actions), keeps one GitHub issue up to date so
 * the repository owner is notified. Nothing is imported or written to data/.
 */
import type { RemoteFile, RemoteFileKind, RemoteScan } from '../shared/types.js';

const ISSUE_MARKER = '<!-- rseq-check';
const KIND_LABELS: Record<RemoteFileKind, string> = {
  calendar: 'Calendrier maître',
  schedule: 'Horaire',
  results: 'Résultats',
  standings: 'Classement',
};

/** Same selection as the admin import panel: files never imported, or newer than the stored data. */
export function pendingFiles(scan: RemoteScan): RemoteFile[] {
  return scan.files.filter((f) => f.status === 'new' || f.status === 'update');
}

/** A file is notified once per publication: a correction at the same address is notified again. */
const fileKey = (f: RemoteFile) => `${f.url}@${f.uploadedAt}`;

const formatDay = (date: string) =>
  new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-CA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

const formatPublished = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-CA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Toronto',
  });

function describeFile(f: RemoteFile): string {
  if (f.kind === 'calendar') return [KIND_LABELS.calendar, f.season].filter(Boolean).join(' ');
  const parts = [KIND_LABELS[f.kind], f.divisionName ?? f.divisionCode];
  if (f.kind === 'standings' && f.tournamentNumber) parts.push(`après le ${f.tournamentNumber}e tournoi`);
  else if (f.date) parts.push(`tournoi du ${formatDay(f.date)}`);
  return parts.filter(Boolean).join(' · ');
}

const statusLabel = (f: RemoteFile) => (f.status === 'new' ? 'Nouveau' : 'Mise à jour');
const countLabel = (n: number) => `${n} fichier${n > 1 ? 's' : ''}`;

/** Plain-text summary for the terminal. */
export function formatCheckReport(scan: RemoteScan): string {
  const pending = pendingFiles(scan);
  const lines = [
    `Site du RSEQ vérifié (${scan.method === 'media-api' ? 'médiathèque' : 'adresses déduites'}) : ${scan.files.length} fichiers publiés.`,
    ...scan.warnings.map((w) => `⚠ ${w}`),
  ];
  if (pending.length === 0) {
    lines.push('Aucun nouveau fichier à importer.');
  } else {
    lines.push(`${countLabel(pending.length)} à importer :`);
    for (const f of pending) {
      lines.push(`  [${statusLabel(f)}] ${describeFile(f)} — ${f.fileName} (publié le ${formatPublished(f.uploadedAt)})`);
    }
    lines.push('Pour les réviser et les importer : Admin → Importations RSEQ → Vérifier les nouveaux fichiers.');
  }
  return lines.join('\n');
}

function fileRows(files: RemoteFile[]): string[] {
  return [
    '| État | Document | Fichier | Publié le |',
    '| --- | --- | --- | --- |',
    ...files.map((f) => `| ${statusLabel(f)} | ${describeFile(f)} | [${f.fileName}](${f.url}) | ${formatPublished(f.uploadedAt)} |`),
  ];
}

function issueTitle(pending: RemoteFile[]): string {
  return `Nouveaux PDF du RSEQ à importer (${pending.length})`;
}

function issueBody(scan: RemoteScan, pending: RemoteFile[]): string {
  return [
    `Le site du RSEQ a publié **${countLabel(pending.length)}** pas encore ${pending.length > 1 ? 'importés' : 'importé'} dans \`data/\` :`,
    '',
    ...fileRows(pending),
    '',
    ...scan.warnings.map((w) => `> ⚠ ${w}`),
    ...(scan.warnings.length ? [''] : []),
    '### Pour les importer',
    '',
    '1. `git pull`, puis `npm run dev`.',
    '2. **Admin → Importations RSEQ → Vérifier les nouveaux fichiers** (http://localhost:5173/admin/importer) : réviser, puis importer.',
    '3. Commit et push de `data/`, puis `npm run deploy`.',
    '',
    'Cette issue est mise à jour à chaque vérification et se ferme dès que les fichiers importés sont poussés dans `data/` sur GitHub.',
    `${ISSUE_MARKER} ${JSON.stringify(pending.map(fileKey))} -->`,
  ].join('\n');
}

function notifiedKeys(body: string): Set<string> {
  const json = body.slice(body.indexOf(ISSUE_MARKER) + ISSUE_MARKER.length).split('-->')[0];
  try {
    return new Set(JSON.parse(json) as string[]);
  } catch {
    return new Set();
  }
}

export interface OpenIssue {
  number: number;
  title: string;
  body: string;
}

export type IssuePlan =
  | { action: 'none' }
  | { action: 'create'; title: string; body: string }
  | { action: 'update'; number: number; title: string; body: string; comment?: string }
  | { action: 'close'; number: number; comment: string };

/** A fallback scan cannot prove that unseen files were imported (e.g. during a site outage). */
function isIncompleteScan(scan: RemoteScan): boolean {
  return scan.method !== 'media-api' || scan.warnings.length > 0;
}

/**
 * One issue stays open while files are pending. GitHub notifies on creation (the owner is
 * assigned) and on comments, so files found later get a comment; edits alone are silent.
 * Incomplete scans (media API unreachable / site outage) never close or shrink an open issue.
 */
export function planIssue(scan: RemoteScan, issue: OpenIssue | undefined): IssuePlan {
  const pending = pendingFiles(scan);
  const incomplete = isIncompleteScan(scan);
  if (pending.length === 0) {
    return issue && !incomplete
      ? { action: 'close', number: issue.number, comment: 'Tous les fichiers signalés sont importés.' }
      : { action: 'none' };
  }
  const title = issueTitle(pending);
  const body = issueBody(scan, pending);
  if (!issue) return { action: 'create', title, body };

  const known = notifiedKeys(issue.body);
  const added = pending.filter((f) => !known.has(fileKey(f)));
  const unchanged = issue.title === title && issue.body.replace(/\r\n/g, '\n').trim() === body.trim();
  if (added.length === 0 && (unchanged || incomplete)) return { action: 'none' };
  const comment = added.length
    ? [`${countLabel(added.length)} de plus à importer :`, '', ...fileRows(added)].join('\n')
    : undefined;
  return { action: 'update', number: issue.number, title, body, comment };
}

interface GithubContext {
  api: string;
  repo: string;
  token: string;
  assignee?: string;
}

interface GithubIssue {
  number: number;
  title: string;
  body: string | null;
  user: { login: string } | null;
  author_association: string;
  pull_request?: unknown;
}

/** GitHub Actions sets everything but GITHUB_TOKEN, which the workflow passes explicitly. */
export function githubContextFromEnv(env: NodeJS.ProcessEnv = process.env): GithubContext {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo } = env;
  if (!token || !repo) {
    throw new Error('--issue exige GITHUB_TOKEN et GITHUB_REPOSITORY (fournis par GitHub Actions).');
  }
  return {
    api: (env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, ''),
    repo,
    token,
    assignee: env.RSEQ_CHECK_ASSIGNEE || env.GITHUB_REPOSITORY_OWNER || undefined,
  };
}

async function github<T>(ctx: GithubContext, method: string, path: string, body?: object): Promise<T> {
  const res = await fetch(`${ctx.api}/repos/${ctx.repo}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${ctx.token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'volleyscore-rseq-check',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`GitHub ${method} ${path} : ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

/** Only issues opened by the workflow or a maintainer: a visitor cannot plant the marker. */
async function findOpenIssue(ctx: GithubContext): Promise<OpenIssue | undefined> {
  const issues = await github<GithubIssue[]>(ctx, 'GET', '/issues?state=open&per_page=100');
  const found = issues.find(
    (i) =>
      !i.pull_request &&
      i.body?.includes(ISSUE_MARKER) &&
      (i.user?.login === 'github-actions[bot]' || ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(i.author_association))
  );
  return found ? { number: found.number, title: found.title, body: found.body ?? '' } : undefined;
}

/** Creates, updates or closes the notification issue; returns what was done. */
export async function syncGithubIssue(scan: RemoteScan, ctx: GithubContext): Promise<string> {
  const plan = planIssue(scan, await findOpenIssue(ctx));
  switch (plan.action) {
    case 'none':
      return isIncompleteScan(scan)
        ? 'Issue GitHub : vérification incomplète, aucun changement appliqué.'
        : 'Issue GitHub : rien à changer.';
    case 'create': {
      const created = await github<GithubIssue>(ctx, 'POST', '/issues', {
        title: plan.title,
        body: plan.body,
        assignees: ctx.assignee ? [ctx.assignee] : [],
      });
      return `Issue GitHub #${created.number} ouverte.`;
    }
    case 'update':
      await github(ctx, 'PATCH', `/issues/${plan.number}`, { title: plan.title, body: plan.body });
      if (plan.comment) await github(ctx, 'POST', `/issues/${plan.number}/comments`, { body: plan.comment });
      return `Issue GitHub #${plan.number} mise à jour${plan.comment ? ' (nouveaux fichiers signalés)' : ''}.`;
    case 'close':
      await github(ctx, 'POST', `/issues/${plan.number}/comments`, { body: plan.comment });
      await github(ctx, 'PATCH', `/issues/${plan.number}`, { state: 'closed', state_reason: 'completed' });
      return `Issue GitHub #${plan.number} fermée.`;
  }
}
