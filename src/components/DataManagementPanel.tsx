import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CalendarRange,
  Check,
  History,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppDataBundle,
  SeasonSummary,
  SnapshotInfo,
  SnapshotKind,
} from '../../shared/types.js';
import {
  activateSeasonApi,
  createCheckpointApi,
  createSeasonApi,
  deleteSeasonApi,
  fetchHistoryApi,
  fetchSeasonsApi,
  renameSeasonApi,
  restoreVersionApi,
} from '../api.js';

interface DataManagementPanelProps {
  data: AppDataBundle;
  onDataChange: (next: AppDataBundle) => void;
  notify: (kind: 'success' | 'error', text: string) => void;
}

const PAGE_SIZE = 30;

const KIND_META: Record<SnapshotKind, { label: string; className: string }> = {
  initial: { label: 'Initial', className: 'bg-slate-100 text-slate-700' },
  external: { label: 'Externe', className: 'bg-amber-100 text-amber-800' },
  import: { label: 'Import', className: 'bg-sky-100 text-sky-800' },
  edit: { label: 'Modification', className: 'bg-indigo-100 text-indigo-800' },
  season: { label: 'Saison', className: 'bg-violet-100 text-violet-800' },
  restore: { label: 'Restauration', className: 'bg-rose-100 text-rose-800' },
  manual: { label: 'Point de sauvegarde', className: 'bg-emerald-100 text-emerald-800' },
  system: { label: 'Système', className: 'bg-slate-100 text-slate-600' },
};

const FILE_LABELS: Record<string, string> = {
  divisions: 'Calendrier',
  teams: 'Équipes',
  standings: 'Classements',
  tournaments: 'Résultats',
  imports: 'Journal des imports',
};

function errorText(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('fr-CA', { dateStyle: 'medium', timeStyle: 'short' });
}

function plural(n: number, word: string) {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

/** "Saison 2026-2027" → "Saison 2027-2028" */
function suggestNextSeasonName(current: string) {
  const match = current.match(/(\d{4})\s*-\s*(\d{4})/);
  if (!match) return '';
  const start = Number(match[1]) + 1;
  const end = Number(match[2]) + 1;
  return current.replace(match[0], `${start}-${end}`);
}

export function DataManagementPanel({ data, onDataChange, notify }: DataManagementPanelProps) {
  const [seasons, setSeasons] = useState<SeasonSummary[] | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotInfo[] | null>(null);
  const [unrecordedChanges, setUnrecordedChanges] = useState<string[]>([]);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const [newSeasonName, setNewSeasonName] = useState(() =>
    suggestNextSeasonName(data.config.seasonName)
  );
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [checkpointLabel, setCheckpointLabel] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const loadHistory = useCallback(async () => {
    const history = await fetchHistoryApi();
    setSnapshots(history.snapshots);
    setUnrecordedChanges(history.unrecordedChanges);
  }, []);

  const load = useCallback(async () => {
    try {
      const [nextSeasons] = await Promise.all([fetchSeasonsApi(), loadHistory()]);
      setSeasons(nextSeasons);
      setLoadError('');
    } catch (err) {
      setLoadError(errorText(err, 'Impossible de charger les données.'));
    }
  }, [loadHistory]);

  useEffect(() => {
    load();
  }, [load]);

  const seasonNames = useMemo(
    () => new Map((seasons ?? data.seasons).map((s) => [s.id, s.name])),
    [seasons, data.seasons]
  );

  const describeFile = (relPath: string) => {
    if (relPath === 'schools.json') return 'Écoles';
    if (relPath === 'seasons/index.json') return 'Liste des saisons';
    // One file per tournament: seasons/<id>/tournaments/<tournamentId>.json
    const seasonFile =
      relPath.match(/^seasons\/([^/]+)\/([^/]+)\.json$/) ?? relPath.match(/^seasons\/([^/]+)\/(tournaments)\/[^/]+\.json$/);
    if (seasonFile) {
      const [, seasonId, base] = seasonFile;
      return `${FILE_LABELS[base] ?? base} (${seasonNames.get(seasonId) ?? seasonId})`;
    }
    const legacy = relPath.match(/^([^/]+)\.json$/);
    if (legacy && FILE_LABELS[legacy[1]]) return `${FILE_LABELS[legacy[1]]} (ancien format)`;
    return relPath;
  };

  const run = async (key: string, action: () => Promise<void>, fallbackError: string) => {
    setBusy(key);
    try {
      await action();
    } catch (err) {
      notify('error', errorText(err, fallbackError));
    } finally {
      setBusy(null);
    }
  };

  const applySeasonResponse = async (res: { seasons: SeasonSummary[]; data: AppDataBundle }) => {
    setSeasons(res.seasons);
    onDataChange(res.data);
    await loadHistory();
  };

  const handleCreateSeason = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newSeasonName.trim();
    if (!name) return;
    const confirmed = window.confirm(
      `Créer la saison « ${name} » et l'activer?\n\n` +
        'La nouvelle saison commence vide : importez ensuite son calendrier maître. ' +
        `La saison « ${data.config.seasonName} » et toutes ses données (tournois, classements, résultats) ` +
        'sont conservées et peuvent être réactivées en tout temps.'
    );
    if (!confirmed) return;
    run(
      'create-season',
      async () => {
        await applySeasonResponse(await createSeasonApi(name));
        setNewSeasonName(suggestNextSeasonName(name));
        notify('success', `Saison « ${name} » créée et activée.`);
      },
      'Impossible de créer la saison.'
    );
  };

  const handleActivate = (season: SeasonSummary) => {
    if (!window.confirm(`Activer la saison « ${season.name} »?\n\nLe site affichera les données de cette saison.`)) {
      return;
    }
    run(
      `activate:${season.id}`,
      async () => {
        await applySeasonResponse(await activateSeasonApi(season.id));
        notify('success', `Saison « ${season.name} » activée.`);
      },
      "Impossible d'activer la saison."
    );
  };

  const handleRename = (season: SeasonSummary) => {
    const name = renameValue.trim();
    if (!name || name === season.name) {
      setRenamingId(null);
      return;
    }
    run(
      `rename:${season.id}`,
      async () => {
        await applySeasonResponse(await renameSeasonApi(season.id, name));
        setRenamingId(null);
        notify('success', `Saison renommée en « ${name} ».`);
      },
      'Impossible de renommer la saison.'
    );
  };

  const handleDelete = (season: SeasonSummary) => {
    if (!window.confirm(`Supprimer la saison vide « ${season.name} »?`)) return;
    run(
      `delete:${season.id}`,
      async () => {
        await applySeasonResponse(await deleteSeasonApi(season.id));
        notify('success', `Saison « ${season.name} » supprimée.`);
      },
      'Impossible de supprimer la saison.'
    );
  };

  const handleCheckpoint = (e: React.FormEvent) => {
    e.preventDefault();
    run(
      'checkpoint',
      async () => {
        const res = await createCheckpointApi(checkpointLabel.trim());
        setSnapshots(res.snapshots);
        setUnrecordedChanges([]);
        setCheckpointLabel('');
        notify('success', `Point de sauvegarde #${res.snapshot.seq} créé.`);
      },
      'Impossible de créer le point de sauvegarde.'
    );
  };

  const handleRestore = (snapshot: SnapshotInfo) => {
    const confirmed = window.confirm(
      `Restaurer la version #${snapshot.seq} (« ${snapshot.label} »)?\n\n` +
        `Toutes les données (saisons, calendriers, équipes, résultats, classements, écoles) reviendront ` +
        `à leur état du ${formatDate(snapshot.createdAt)}.\n\n` +
        "L'état actuel reste dans l'historique : cette restauration pourra être annulée."
    );
    if (!confirmed) return;
    run(
      `restore:${snapshot.id}`,
      async () => {
        const res = await restoreVersionApi(snapshot.id);
        onDataChange(res.data);
        setSnapshots(res.snapshots);
        setUnrecordedChanges([]);
        setSeasons(await fetchSeasonsApi());
        const [latest, previous] = res.snapshots;
        const undo =
          latest?.kind === 'restore' && previous
            ? ` Pour annuler, restaurez la version #${previous.seq}.`
            : '';
        notify('success', `Version #${res.restored.seq} restaurée.${undo}`);
      },
      'Impossible de restaurer cette version.'
    );
  };

  const isEmptySeason = (s: SeasonSummary) =>
    s.divisions + s.teams + s.tournaments + s.standings === 0;

  const latest = snapshots?.[0];
  const hasUnrecordedChanges = unrecordedChanges.length > 0;

  return (
    <div className="space-y-6">
      {loadError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          <span>{loadError}</span>
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-3 py-1.5 text-xs font-bold text-rose-700 shadow-sm"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Réessayer
          </button>
        </div>
      )}

      {/* Seasons */}
      <section className="rounded-3xl border border-slate-200/80 bg-surface p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <CalendarRange className="h-5 w-5 text-slate-700" />
          <h3 className="text-lg font-extrabold text-slate-900">Saisons</h3>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Une seule saison est active à la fois : c'est celle que le site affiche et dans laquelle
          les PDF sont importés. Les saisons précédentes sont conservées intégralement, avec chacun
          de leurs tournois et classements.
        </p>

        <div className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200">
          {!seasons && !loadError && (
            <p className="flex items-center gap-2 px-4 py-4 text-sm text-slate-500">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              Chargement des saisons...
            </p>
          )}
          {seasons?.map((season) => {
            const renaming = renamingId === season.id;
            return (
              <div
                key={season.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  {renaming ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleRename(season);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        maxLength={60}
                        autoFocus
                        aria-label="Nouveau nom de la saison"
                        className="w-56 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold"
                      />
                      <button
                        type="submit"
                        disabled={busy !== null}
                        className="rounded-lg bg-ink p-1.5 text-white disabled:opacity-50"
                        title="Enregistrer"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        className="rounded-lg bg-slate-100 p-1.5 text-slate-600"
                        title="Annuler"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900">{season.name}</span>
                      {season.active && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          Active
                        </span>
                      )}
                    </div>
                  )}
                  <p className="mt-0.5 text-xs text-slate-500">
                    {plural(season.divisions, 'catégorie')} · {plural(season.teams, 'équipe')} ·{' '}
                    {plural(season.tournaments, 'tournoi')} · {plural(season.standings, 'classement')} ·
                    créée le {new Date(season.createdAt).toLocaleDateString('fr-CA')}
                  </p>
                </div>

                {!renaming && (
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {!season.active && (
                      <button
                        onClick={() => handleActivate(season)}
                        disabled={busy !== null}
                        className="rounded-lg bg-ink px-3 py-1.5 text-xs font-bold text-white hover:bg-ink-hover disabled:opacity-50"
                      >
                        Activer
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setRenamingId(season.id);
                        setRenameValue(season.name);
                      }}
                      disabled={busy !== null}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Renommer
                    </button>
                    {!season.active && isEmptySeason(season) && (
                      <button
                        onClick={() => handleDelete(season)}
                        disabled={busy !== null}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Supprimer
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <form
          onSubmit={handleCreateSeason}
          className="mt-5 flex flex-col gap-2 rounded-2xl bg-slate-50 p-4 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label htmlFor="new-season-name" className="text-xs font-bold text-slate-600">
              Nouvelle saison
            </label>
            <input
              id="new-season-name"
              value={newSeasonName}
              onChange={(e) => setNewSeasonName(e.target.value)}
              maxLength={60}
              placeholder="ex. Saison 2027-2028"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-surface px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy !== null || !newSeasonName.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white hover:bg-ink-hover disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Créer et activer
          </button>
        </form>
      </section>

      {/* Version history */}
      <section className="rounded-3xl border border-slate-200/80 bg-surface p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-slate-700" />
          <h3 className="text-lg font-extrabold text-slate-900">Historique des versions</h3>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Chaque import et chaque modification enregistre automatiquement une version complète des
          données. Restaurer une version remet toutes les données dans cet état; l'état actuel reste
          dans l'historique, donc une restauration peut elle-même être annulée.
        </p>
        <p className="mt-2 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Si l'application ne démarre plus, arrêtez le serveur puis utilisez{' '}
            <code className="rounded bg-surface px-1 py-0.5 text-slate-800">npm run data -- list</code> et{' '}
            <code className="rounded bg-surface px-1 py-0.5 text-slate-800">npm run data -- restore &lt;n&gt;</code>.
            L'historique est stocké dans <code className="rounded bg-surface px-1 py-0.5 text-slate-800">data/history/</code>{' '}
            : copiez aussi le dossier <code className="rounded bg-surface px-1 py-0.5 text-slate-800">data/</code> ailleurs
            de temps en temps.
          </span>
        </p>

        <form onSubmit={handleCheckpoint} className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="checkpoint-label" className="text-xs font-bold text-slate-600">
              Point de sauvegarde (facultatif : description)
            </label>
            <input
              id="checkpoint-label"
              value={checkpointLabel}
              onChange={(e) => setCheckpointLabel(e.target.value)}
              maxLength={120}
              placeholder="ex. Avant l'import du 3e tournoi"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy !== null}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 dark:hover:bg-emerald-500 disabled:opacity-50"
          >
            <BookmarkPlus className="h-4 w-4" />
            Créer un point de sauvegarde
          </button>
        </form>

        <div className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200">
          {latest && hasUnrecordedChanges && (
            <div className="flex items-start gap-2 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <strong>Fichiers modifiés hors de l'application</strong> depuis la version #{latest.seq} :{' '}
                {unrecordedChanges.map(describeFile).join(', ')}. Ces modifications seront ajoutées à
                l'historique à la prochaine opération. Pour les annuler, restaurez la version #{latest.seq}.
              </p>
            </div>
          )}
          {!snapshots && !loadError && (
            <p className="flex items-center gap-2 px-4 py-4 text-sm text-slate-500">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              Chargement de l'historique...
            </p>
          )}
          {snapshots?.length === 0 && (
            <p className="px-4 py-4 text-sm text-slate-500">Aucune version enregistrée pour le moment.</p>
          )}
          {latest &&
            snapshots?.slice(0, visibleCount).map((snapshot) => {
              const kind = KIND_META[snapshot.kind] ?? KIND_META.system;
              const isCurrent = snapshot.id === latest.id && !hasUnrecordedChanges;
              const stats = snapshot.stats;
              const files = [...new Set(snapshot.changedFiles.map(describeFile))];
              return (
                <div
                  key={snapshot.id}
                  className={`flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between ${
                    isCurrent ? 'bg-emerald-50/40' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-400">#{snapshot.seq}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${kind.className}`}>
                        {kind.label}
                      </span>
                      <span className="font-bold text-slate-900">{snapshot.label}</span>
                      {isCurrent && (
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                          Version actuelle
                        </span>
                      )}
                    </div>
                    {snapshot.detail && <p className="text-xs text-slate-600">{snapshot.detail}</p>}
                    <p className="text-xs text-slate-500">
                      {formatDate(snapshot.createdAt)}
                      {stats &&
                        ` · ${stats.seasonName ?? 'Ancien format'} : ${plural(stats.teams, 'équipe')}, ${plural(
                          stats.tournaments,
                          'tournoi'
                        )}, ${plural(stats.standings, 'classement')}`}
                    </p>
                    {files.length > 0 && (
                      <p className="text-[11px] text-slate-400">
                        Fichiers modifiés : {files.slice(0, 6).join(', ')}
                        {files.length > 6 && ` et ${files.length - 6} autre(s)`}
                      </p>
                    )}
                  </div>
                  {!isCurrent && (
                    <button
                      onClick={() => handleRestore(snapshot)}
                      disabled={busy !== null}
                      className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {busy === `restore:${snapshot.id}` ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      Restaurer
                    </button>
                  )}
                </div>
              );
            })}
        </div>
        {snapshots && snapshots.length > visibleCount && (
          <button
            onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
            className="mt-3 w-full rounded-xl bg-slate-100 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
          >
            Afficher plus ({snapshots.length - visibleCount} version(s) plus ancienne(s))
          </button>
        )}
      </section>
    </div>
  );
}
