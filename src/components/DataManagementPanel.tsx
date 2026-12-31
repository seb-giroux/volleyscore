import { useAdminI18n } from '../adminMessages.js';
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

/** "Saison 2026-2027" → "Saison 2027-2028" */
function suggestNextSeasonName(current: string) {
  const match = current.match(/(\d{4})\s*-\s*(\d{4})/);
  if (!match) return '';
  const start = Number(match[1]) + 1;
  const end = Number(match[2]) + 1;
  return current.replace(match[0], `${start}-${end}`);
}

export function DataManagementPanel({ data, onDataChange, notify }: DataManagementPanelProps) {
  const ui = useAdminI18n();
  const { tr } = ui;
  const kinds: Record<SnapshotKind, { label: string; className: string }> = {
    initial: { label: tr('Initial', 'Initial', 'Inicial'), className: 'bg-slate-100 text-slate-700' },
    external: { label: tr('Externe', 'External', 'Externo'), className: 'bg-amber-100 text-amber-800' },
    import: { label: tr('Import', 'Import', 'Importación'), className: 'bg-sky-100 text-sky-800' },
    edit: { label: tr('Modification', 'Edit', 'Cambio'), className: 'bg-indigo-100 text-indigo-800' },
    season: { label: tr('Saison', 'Season', 'Temporada'), className: 'bg-violet-100 text-violet-800' },
    restore: { label: tr('Restauration', 'Restore', 'Restauración'), className: 'bg-rose-100 text-rose-800' },
    manual: { label: tr('Point de sauvegarde', 'Checkpoint', 'Punto de restauración'), className: 'bg-emerald-100 text-emerald-800' },
    system: { label: ui.system, className: 'bg-slate-100 text-slate-600' },
  };
  const fileLabels: Record<string, string> = {
    divisions: ui.calendarLabel,
    teams: ui.teams,
    standings: ui.standingsTables,
    tournaments: ui.results,
    imports: ui.importLog,
    schedules: ui.gameSchedule,
  };
  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString(ui.locale, { dateStyle: 'medium', timeStyle: 'short' });
  const [seasons, setSeasons] = useState<SeasonSummary[] | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotInfo[] | null>(null);
  const [unrecordedChanges, setUnrecordedChanges] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<Error | null>(null);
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
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [loadHistory]);

  useEffect(() => {
    load();
  }, [load]);

  const seasonNames = useMemo(
    () => new Map((seasons ?? data.seasons).map((s) => [s.id, ui.season(s.name)])),
    [seasons, data.seasons, ui]
  );

  const describeFile = (relPath: string) => {
    if (relPath === 'schools.json') return ui.adminTabs.schools;
    if (relPath === 'seasons/index.json') return ui.seasonList;
    // One file per tournament: seasons/<id>/tournaments/<tournamentId>.json
    const seasonFile =
      relPath.match(/^seasons\/([^/]+)\/([^/]+)\.json$/) ?? relPath.match(/^seasons\/([^/]+)\/(tournaments|schedules)\/[^/]+\.json$/);
    if (seasonFile) {
      const [, seasonId, base] = seasonFile;
      return `${fileLabels[base] ?? base} (${seasonNames.get(seasonId) ?? seasonId})`;
    }
    const legacy = relPath.match(/^([^/]+)\.json$/);
    if (legacy && fileLabels[legacy[1]]) return `${fileLabels[legacy[1]]} (${ui.legacy})`;
    return relPath;
  };

  const run = async (key: string, action: () => Promise<void>, fallbackError: string) => {
    setBusy(key);
    try {
      await action();
    } catch (err) {
      notify('error', ui.errorText(err, fallbackError));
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
    const confirmed = window.confirm(ui.createConfirm(name, ui.season(data.config.seasonName)));
    if (!confirmed) return;
    run(
      'create-season',
      async () => {
        await applySeasonResponse(await createSeasonApi(name));
        setNewSeasonName(suggestNextSeasonName(name));
        notify('success', tr(`Saison « ${name} » créée et activée.`, `Season “${name}” created and activated.`, `Temporada «${name}» creada y activada.`));
      },
      ui.createError
    );
  };

  const handleActivate = (season: SeasonSummary) => {
    const name = ui.season(season.name);
    if (!window.confirm(tr(
      `Activer la saison « ${name} »?\n\nLe site affichera les données de cette saison.`,
      `Activate “${name}”?\n\nThe site will display this season’s data.`,
      `¿Activar «${name}»?\n\nEl sitio mostrará los datos de esta temporada.`
    ))) return;
    run(
      `activate:${season.id}`,
      async () => {
        await applySeasonResponse(await activateSeasonApi(season.id));
        notify('success', tr(`Saison « ${name} » activée.`, `Season “${name}” activated.`, `Temporada «${name}» activada.`));
      },
      ui.activateError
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
        notify('success', tr(`Saison renommée en « ${name} ».`, `Season renamed to “${name}”.`, `Temporada renombrada a «${name}».`));
      },
      ui.renameError
    );
  };

  const handleDelete = (season: SeasonSummary) => {
    const name = ui.season(season.name);
    if (!window.confirm(tr(`Supprimer la saison vide « ${name} »?`, `Delete the empty season “${name}”?`, `¿Eliminar la temporada vacía «${name}»?`))) return;
    run(
      `delete:${season.id}`,
      async () => {
        await applySeasonResponse(await deleteSeasonApi(season.id));
        notify('success', tr(`Saison « ${name} » supprimée.`, `Season “${name}” deleted.`, `Temporada «${name}» eliminada.`));
      },
      ui.deleteError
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
        const seq = res.snapshot.seq;
        notify('success', tr(`Point de sauvegarde #${seq} créé.`, `Checkpoint #${seq} created.`, `Punto de restauración n.º ${seq} creado.`));
      },
      ui.checkpointError
    );
  };

  const handleRestore = (snapshot: SnapshotInfo) => {
    const confirmed = window.confirm(ui.restoreConfirm(snapshot.seq, snapshot.label, formatDate(snapshot.createdAt)));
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
            ? tr(` Pour annuler, restaurez la version #${previous.seq}.`, ` To undo, restore version #${previous.seq}.`, ` Para deshacerlo, restaura la versión n.º ${previous.seq}.`)
            : '';
        const seq = res.restored.seq;
        notify('success', tr(`Version #${seq} restaurée.`, `Version #${seq} restored.`, `Versión n.º ${seq} restaurada.`) + undo);
      },
      ui.restoreError
    );
  };

  const isEmptySeason = (s: SeasonSummary) =>
    s.divisions + s.teams + s.tournaments + s.standings === 0;

  const latest = snapshots?.[0];
  const hasUnrecordedChanges = unrecordedChanges.length > 0;

  return (
    <div className="space-y-4">
      {loadError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          <span>{ui.errorText(loadError, ui.loadError)}</span>
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-3 py-1.5 text-xs font-bold text-rose-700 shadow-sm"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {ui.retry}
          </button>
        </div>
      )}

      {/* Seasons */}
      <section className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <CalendarRange className="h-5 w-5 text-slate-700" />
          <h3 className="text-lg font-extrabold text-slate-900">{ui.seasons}</h3>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          {ui.seasonsHint}
        </p>

        <div className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200">
          {!seasons && !loadError && (
            <p role="status" className="flex items-center gap-2 p-4 text-sm text-slate-600">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              {ui.loadingSeasons}
            </p>
          )}
          {seasons?.map((season) => {
            const renaming = renamingId === season.id;
            return (
              <div
                key={season.id}
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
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
                        aria-label={ui.seasonInput}
                        className="w-56 min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold"
                      />
                      <button
                        type="submit"
                        disabled={busy !== null}
                        className="rounded-lg bg-ink p-1.5 text-white disabled:opacity-50"
                        title={ui.saveName}
                        aria-label={ui.saveName}
                      >
                        {busy === `rename:${season.id}` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        className="rounded-lg bg-slate-100 p-1.5 text-slate-600"
                        title={ui.cancel}
                        aria-label={ui.cancel}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 break-words font-extrabold text-slate-900">{ui.season(season.name)}</span>
                      {season.active && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          {ui.active}
                        </span>
                      )}
                    </div>
                  )}
                  <p className="mt-0.5 text-xs text-slate-500">
                    {ui.categoryCount(season.divisions)} · {ui.teamCount(season.teams)} ·{' '}
                    {ui.tournamentCount(season.tournaments)} · {ui.standingsCount(season.standings)} ·{' '}
                    {ui.createdOn} {new Date(season.createdAt).toLocaleDateString(ui.locale)}
                  </p>
                </div>

                {!renaming && (
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {!season.active && (
                      <button
                        onClick={() => handleActivate(season)}
                        disabled={busy !== null}
                        className="inline-flex items-center gap-1 rounded-lg bg-ink px-3 py-1.5 text-xs font-bold text-white hover:bg-ink-hover disabled:opacity-50"
                      >
                        {busy === `activate:${season.id}` && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                        {ui.activate}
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
                      {ui.rename}
                    </button>
                    {!season.active && isEmptySeason(season) && (
                      <button
                        onClick={() => handleDelete(season)}
                        disabled={busy !== null}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        {busy === `delete:${season.id}` ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                        {ui.remove}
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
          className="mt-3 flex flex-col gap-2 rounded-2xl bg-slate-50 p-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label htmlFor="new-season-name" className="text-xs font-bold text-slate-600">
              {ui.newSeason}
            </label>
            <input
              id="new-season-name"
              value={newSeasonName}
              onChange={(e) => setNewSeasonName(e.target.value)}
              maxLength={60}
              placeholder={ui.seasonExample}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-surface px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy !== null || !newSeasonName.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white hover:bg-ink-hover disabled:opacity-50"
          >
            {busy === 'create-season' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {ui.createActivate}
          </button>
        </form>
      </section>

      {/* Version history */}
      <section className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-slate-700" />
          <h3 className="text-lg font-extrabold text-slate-900">{ui.history}</h3>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          {ui.historyHint}
        </p>
        <details className="mt-2 rounded-xl bg-slate-50 px-3 text-xs text-slate-600">
          <summary className="cursor-pointer py-2 font-bold text-slate-700">
            <Terminal className="mx-1 inline h-3.5 w-3.5" />
            {ui.recoveryTitle}
          </summary>
          <p className="pb-3 leading-relaxed">
            {ui.recovery}{' '}
            <code className="rounded bg-surface px-1 py-0.5 text-slate-800">npm run data -- list</code> {ui.and}{' '}
            <code className="rounded bg-surface px-1 py-0.5 text-slate-800">npm run data -- restore &lt;n&gt;</code>{ui.storedIn} <code className="rounded bg-surface px-1 py-0.5 text-slate-800">data/history/</code>{' '}
            {ui.backup} <code className="rounded bg-surface px-1 py-0.5 text-slate-800">data/</code> {ui.elsewhere}
          </p>
        </details>

        <form onSubmit={handleCheckpoint} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="checkpoint-label" className="text-xs font-bold text-slate-600">
              {ui.checkpoint}
            </label>
            <input
              id="checkpoint-label"
              value={checkpointLabel}
              onChange={(e) => setCheckpointLabel(e.target.value)}
              maxLength={120}
              placeholder={ui.checkpointExample}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy !== null}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white hover:bg-ink-hover disabled:opacity-50"
          >
            {busy === 'checkpoint' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <BookmarkPlus className="h-4 w-4" />}
            {ui.newCheckpoint}
          </button>
        </form>

        <div className="mt-4 divide-y divide-slate-200 rounded-2xl border border-slate-200">
          {latest && hasUnrecordedChanges && (
            <div className="flex items-start gap-2 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <strong>{ui.externalFiles}</strong> {ui.since}{latest.seq} :{' '}
                {unrecordedChanges.map(describeFile).join(', ')}{ui.historyNext}{latest.seq}.
              </p>
            </div>
          )}
          {!snapshots && !loadError && (
            <p role="status" className="flex items-center gap-2 p-4 text-sm text-slate-600">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              {ui.loadingHistory}
            </p>
          )}
          {snapshots?.length === 0 && (
            <p className="px-4 py-4 text-sm text-slate-500">{ui.noVersions}</p>
          )}
          {latest &&
            snapshots?.slice(0, visibleCount).map((snapshot) => {
              const kind = kinds[snapshot.kind] ?? kinds.system;
              const isCurrent = snapshot.id === latest.id && !hasUnrecordedChanges;
              const stats = snapshot.stats;
              const files = [...new Set(snapshot.changedFiles.map(describeFile))];
              return (
                <div
                  key={snapshot.id}
                  className={`flex flex-col gap-2 px-4 py-2.5 first:rounded-t-2xl last:rounded-b-2xl sm:flex-row sm:items-start sm:justify-between ${
                    isCurrent ? 'bg-emerald-50' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-600">#{snapshot.seq}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${kind.className}`}>
                        {kind.label}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{snapshot.label}</span>
                      {isCurrent && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          {ui.currentVersion}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-3 text-xs text-slate-600">
                      <time dateTime={snapshot.createdAt} className="tabular-nums">{formatDate(snapshot.createdAt)}</time>
                      {stats && <span>{stats.seasonName ? ui.season(stats.seasonName) : ui.legacy}</span>}
                      {(snapshot.detail || stats || files.length > 0) && (
                        <details className="open:w-full">
                          <summary className="cursor-pointer py-1 font-semibold text-sky-800">{ui.versionDetails}</summary>
                          {snapshot.detail && <p>{snapshot.detail}</p>}
                          {stats && <p>{ui.teamCount(stats.teams)} · {ui.tournamentCount(stats.tournaments)} · {ui.standingsCount(stats.standings)}</p>}
                          {files.length > 0 && <p>{ui.changedFiles} {files.join(', ')}</p>}
                        </details>
                      )}
                    </div>
                  </div>
                  {!isCurrent && (
                    <button
                      onClick={() => handleRestore(snapshot)}
                      title={`${ui.restore} #${snapshot.seq} — ${snapshot.label}`}
                      disabled={busy !== null}
                      className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {busy === `restore:${snapshot.id}` ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      {ui.restore}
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
            {ui.showMore(snapshots.length - visibleCount)}
          </button>
        )}
      </section>
    </div>
  );
}
