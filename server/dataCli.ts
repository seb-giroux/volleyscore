/**
 * Data recovery and RSEQ check from the command line — works even when the server cannot start
 * (e.g. a corrupt data file):
 *
 *   npm run data -- list [count]      Saved versions, newest first
 *   npm run data -- restore <n|id>    Put back version #n (the current state stays in the history)
 *   npm run data -- snapshot [label]  Save the current state as a named version
 *   npm run data -- check [--issue]   List the RSEQ PDFs to import (read only); --issue also keeps
 *                                     a GitHub issue up to date (see rseqCheck.ts)
 *
 * Stop the server before restoring so it does not write at the same time.
 */
import { DATA_DIR } from './fsStore.js';
import { createCheckpoint, getSnapshot, getUnrecordedChanges, listSnapshots } from './history.js';
import { formatCheckReport, githubContextFromEnv, syncGithubIssue } from './rseqCheck.js';
import { restoreVersion, scanRseqFiles } from './store.js';
import type { SnapshotInfo } from '../shared/types.js';

function formatLine(s: SnapshotInfo): string {
  const date = new Date(s.createdAt).toLocaleString('fr-CA', { dateStyle: 'short', timeStyle: 'medium' });
  const stats = s.stats
    ? ` [${s.stats.seasonName ?? 'ancien format'} : ${s.stats.divisions} div., ${s.stats.teams} éq., ${s.stats.tournaments} tournois, ${s.stats.standings} class.]`
    : '';
  return `#${String(s.seq).padEnd(4)} ${date}  ${s.kind.padEnd(8)} ${s.label}${s.detail ? ` — ${s.detail}` : ''}${stats}`;
}

async function main() {
  const [command = 'list', ...args] = process.argv.slice(2);
  console.log(`Dossier de données : ${DATA_DIR}\n`);

  if (command === 'list') {
    const count = Number(args[0]) || 30;
    const snapshots = await listSnapshots();
    if (snapshots.length === 0) {
      console.log('Aucune version enregistrée.');
      return;
    }
    const pending = await getUnrecordedChanges();
    if (pending.length > 0) {
      console.log(
        `⚠ Fichiers modifiés depuis la version #${snapshots[0].seq} (pas encore dans l'historique) : ${pending.join(', ')}\n` +
          `  Pour annuler ces modifications : npm run data -- restore ${snapshots[0].seq}\n`
      );
    }
    for (const s of snapshots.slice(0, count)) console.log(formatLine(s));
    if (snapshots.length > count) console.log(`… ${snapshots.length - count} versions plus anciennes.`);
  } else if (command === 'restore') {
    if (!args[0]) throw new Error('Usage : npm run data -- restore <numéro de version>');
    const target = await getSnapshot(args[0]);
    console.log(`Restauration de :\n  ${formatLine(target)}\n`);
    await restoreVersion(args[0]);
    console.log('Terminé. Nouvel état :');
    console.log(`  ${formatLine((await listSnapshots())[0])}`);
  } else if (command === 'snapshot') {
    const snapshot = await createCheckpoint(args.join(' ').trim() || 'Point de sauvegarde manuel');
    console.log(`Version enregistrée :\n  ${formatLine(snapshot)}`);
  } else if (command === 'check') {
    const github = args.includes('--issue') ? githubContextFromEnv() : undefined;
    const scan = await scanRseqFiles();
    console.log(formatCheckReport(scan));
    if (github) console.log(await syncGithubIssue(scan, github));
  } else {
    throw new Error(`Commande inconnue : ${command} (list | restore | snapshot | check)`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
