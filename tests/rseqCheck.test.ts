import assert from 'node:assert/strict';
import test from 'node:test';
import { planIssue, type IssuePlan, type OpenIssue } from '../server/rseqCheck.js';
import type { RemoteFile, RemoteScan } from '../shared/types.js';

const results: RemoteFile = {
  kind: 'results',
  url: 'https://ce.rseq.ca/wp-content/uploads/2026/12/Resultats-JMD4-13-dec.pdf',
  fileName: 'Resultats-JMD4-13-dec.pdf',
  uploadedAt: '2026-12-17T14:06:52.000Z',
  divisionName: 'Juvénile Masculin D4',
  date: '2026-12-13',
  status: 'new',
};
const standings: RemoteFile = {
  kind: 'standings',
  url: 'https://ce.rseq.ca/wp-content/uploads/2026/12/JMD4-Classement-apres-2e-tournoi.pdf',
  fileName: 'JMD4-Classement-apres-2e-tournoi.pdf',
  uploadedAt: '2026-12-18T15:00:00.000Z',
  divisionName: 'Juvénile Masculin D4',
  tournamentNumber: 2,
  status: 'update',
};
const imported: RemoteFile = { ...results, url: 'https://ce.rseq.ca/old.pdf', fileName: 'old.pdf', status: 'imported' };

const scanOf = (...files: RemoteFile[]): RemoteScan => ({
  checkedAt: '2026-12-31T15:00:00.000Z',
  method: 'media-api',
  warnings: [],
  files,
  missing: [],
  missingStandings: [],
  missingSchedules: [],
});

function expectAction<A extends IssuePlan['action']>(plan: IssuePlan, action: A): Extract<IssuePlan, { action: A }> {
  if (plan.action !== action) assert.fail(`expected ${action}, got ${plan.action}`);
  return plan as Extract<IssuePlan, { action: A }>;
}

function openedIssue(scan: RemoteScan): OpenIssue {
  const plan = expectAction(planIssue(scan, undefined), 'create');
  return { number: 7, title: plan.title, body: plan.body };
}

test('opens an issue listing only the files to import', () => {
  const plan = expectAction(planIssue(scanOf(results, imported), undefined), 'create');
  assert.equal(plan.title, 'Nouveaux PDF du RSEQ à importer (1)');
  assert.match(plan.body, /\| Nouveau \| Résultats · Juvénile Masculin D4 · tournoi du 13 décembre 2026 \| \[Resultats-JMD4-13-dec\.pdf\]/);
  assert.doesNotMatch(plan.body, /old\.pdf/);
  assert.equal(planIssue(scanOf(imported), undefined).action, 'none');
});

test('leaves the issue alone while the same files are waiting', () => {
  const scan = scanOf(results);
  const issue = openedIssue(scan);
  assert.deepEqual(planIssue(scan, { ...issue, body: issue.body.replace(/\n/g, '\r\n') }), { action: 'none' });
});

test('comments only the files published since the issue was opened', () => {
  const issue = openedIssue(scanOf(results));
  const plan = expectAction(planIssue(scanOf(standings, results), issue), 'update');
  assert.equal(plan.title, 'Nouveaux PDF du RSEQ à importer (2)');
  assert.match(plan.comment ?? '', /\| Mise à jour \| Classement · Juvénile Masculin D4 · après le 2e tournoi \|/);
  assert.doesNotMatch(plan.comment ?? '', /Resultats-JMD4/);
});

test('a correction published again at the same address is notified again', () => {
  const issue = openedIssue(scanOf(results));
  const plan = expectAction(planIssue(scanOf({ ...results, uploadedAt: '2026-12-20T10:00:00.000Z' }), issue), 'update');
  assert.match(plan.comment ?? '', /Resultats-JMD4-13-dec\.pdf/);
});

test('updates silently when some files were imported, and closes once all are', () => {
  const issue = openedIssue(scanOf(results, standings));
  const partial = expectAction(planIssue(scanOf(results, { ...standings, status: 'imported' }), issue), 'update');
  assert.equal(partial.comment, undefined);
  assert.equal(planIssue(scanOf({ ...results, status: 'imported' }), issue).action, 'close');
});

test('does not close or shrink an open issue when the RSEQ scan is incomplete', () => {
  const issue = openedIssue(scanOf(results, standings));
  const outage: RemoteScan = {
    ...scanOf(),
    method: 'url-probe',
    warnings: ['Médiathèque RSEQ inaccessible (HTTP 503)'],
  };
  assert.deepEqual(planIssue(outage, issue), { action: 'none' });

  const partialFallback: RemoteScan = { ...outage, files: [results] };
  assert.deepEqual(planIssue(partialFallback, issue), { action: 'none' });
});
