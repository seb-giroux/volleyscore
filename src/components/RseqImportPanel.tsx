import { useAdminI18n } from '../adminMessages.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, ExternalLink, Eye, Globe, LoaderCircle, RefreshCw } from 'lucide-react';
import type {
  AppDataBundle,
  ParsedPdfPayload,
  RemoteFile,
  RemoteFileKind,
  RemoteFileStatus,
  RemoteImportOutcome,
  RemoteMissingTournament,
  RemoteScan,
} from '../../shared/types.js';
import { importRseqFilesApi, parseRseqFileApi, scanRseqFilesApi } from '../api.js';

interface RseqImportPanelProps {
  data: AppDataBundle;
  onDataChange: (next: AppDataBundle) => void;
  onReview: (payload: ParsedPdfPayload) => void;
  notify: (kind: 'success' | 'error', text: string) => void;
}

const STATUS_CLASSES: Record<RemoteFileStatus, string> = {
  new: 'bg-emerald-100 text-emerald-800',
  update: 'bg-amber-100 text-amber-800',
  imported: 'bg-slate-100 text-slate-600',
  played: 'bg-slate-100 text-slate-600',
  superseded: 'bg-slate-100 text-slate-600',
  unmatched: 'bg-rose-100 text-rose-700',
};

const STATUS_ORDER: RemoteFileStatus[] = ['new', 'update', 'imported', 'played', 'superseded', 'unmatched'];

type AdminI18n = ReturnType<typeof useAdminI18n>;

const scanSections = (ui: AdminI18n): Array<{
  kind: RemoteFileKind;
  title: string;
  column: string;
  allImported: string;
  noneFound?: string;
  missingTitle?: string;
}> => [
  {
    kind: 'calendar',
    title: ui.pdfTypes.calendar,
    column: ui.calendarLabel,
    allImported: ui.tr('Le calendrier maître publié est déjà importé.', 'The published master calendar has already been imported.', 'El calendario general publicado ya se ha importado.'),
    noneFound: ui.tr('Aucun calendrier maître de la saison trouvé sur le site RSEQ.', 'No master calendar for this season found on the RSEQ website.', 'No se encontró el calendario general de esta temporada en el sitio del RSEQ.'),
  },
  {
    kind: 'schedule',
    title: ui.tr('Horaires de tournoi', 'Tournament schedules', 'Horarios de torneos'),
    column: ui.tournament,
    allImported: ui.tr('Aucun nouvel horaire de tournoi à venir.', 'No new schedules for upcoming tournaments.', 'No hay horarios nuevos para los próximos torneos.'),
    missingTitle: ui.tr('Horaires pas encore publiés', 'Schedules not yet published', 'Horarios aún no publicados'),
  },
  {
    kind: 'results',
    title: ui.pdfTypes.results,
    column: ui.tournament,
    allImported: ui.tr('Tous les résultats publiés sont déjà importés.', 'All published results have already been imported.', 'Todos los resultados publicados ya se han importado.'),
    missingTitle: ui.tr('Tournois passés sans résultats publiés', 'Past tournaments with no published results', 'Torneos anteriores sin resultados publicados'),
  },
  {
    kind: 'standings',
    title: ui.standingsTables,
    column: ui.standings,
    allImported: ui.tr('Tous les classements publiés sont déjà importés.', 'All published standings have already been imported.', 'Todas las clasificaciones publicadas ya se han importado.'),
    missingTitle: ui.tr('Classements pas encore publiés', 'Standings not yet published', 'Clasificaciones aún no publicadas'),
  },
];

const isActionable = (f: RemoteFile) => f.status === 'new' || f.status === 'update';

function formatDay(ui: AdminI18n, iso?: string): string {
  if (!iso) return '—';
  return new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(ui.locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function fileTitle(ui: AdminI18n, f: RemoteFile): string {
  if (f.kind === 'calendar') return ui.pdfTypes.calendar;
  return f.divisionName ? ui.division(f.divisionName) : f.divisionCode ?? f.fileName;
}

function fileDetail(ui: AdminI18n, kind: RemoteFileKind, f: RemoteFile | RemoteMissingTournament): string {
  if (kind === 'calendar' && 'status' in f) {
    const season = f.season ? ui.season(`Saison ${f.season}`) : ui.tr('Saison non indiquée', 'Season not specified', 'Temporada sin especificar');
    const detail = f.status === 'unmatched'
      ? ui.tr('autre saison', 'different season', 'otra temporada')
      : ui.tr('horaire, écoles hôtes et sections', 'schedule, host schools and pools', 'horario, escuelas anfitrionas y grupos');
    return `${season} · ${detail}`;
  }
  if (kind === 'standings') {
    const after = ui.tr('Après le tournoi', 'After tournament', 'Tras el torneo');
    return `${after} ${f.tournamentNumber ?? '?'}${f.date ? ` (${formatDay(ui, f.date)})` : ''}`;
  }
  return `${formatDay(ui, f.date)}${f.tournamentNumber ? ` · ${ui.tournament} ${f.tournamentNumber}` : ''}`;
}

/** The data a scan compares with: when it changes, the statuses are stale. */
const savedData = (d: AppDataBundle) => ({
  divisions: d.divisions,
  tournaments: d.tournaments,
  standings: d.standings,
  schedules: d.schedules,
});

/** Master calendar, results, standings and schedule PDFs published on the RSEQ website: one scan, one import for all. */
export function RseqImportPanel({ data, onDataChange, onReview, notify }: RseqImportPanelProps) {
  const ui = useAdminI18n();
  const { tr } = ui;
  const statusLabels: Record<RemoteFileStatus, [string, string]> = {
    new: [tr('Nouveau', 'New', 'Nuevo'), tr('Nouveaux', 'New', 'Nuevos')],
    update: [tr('Mise à jour', 'Update', 'Actualización'), tr('Mises à jour', 'Updates', 'Actualizaciones')],
    imported: [tr('Déjà importé', 'Already imported', 'Ya importado'), tr('Déjà importés', 'Already imported', 'Ya importados')],
    played: [tr('Tournoi passé', 'Past tournament', 'Torneo anterior'), tr('Tournois passés', 'Past tournaments', 'Torneos anteriores')],
    superseded: [tr('Remplacé', 'Superseded', 'Sustituido'), tr('Remplacés', 'Superseded', 'Sustituidos')],
    unmatched: [tr('Non reconnu', 'Unrecognized', 'Sin identificar'), tr('Non reconnus', 'Unrecognized', 'Sin identificar')],
  };
  const [scan, setScan] = useState<RemoteScan | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<'scan' | 'import' | string | null>(null);
  const [outcomes, setOutcomes] = useState<RemoteImportOutcome[] | null>(null);

  const runScan = useCallback(async () => {
    setBusy('scan');
    try {
      const result = await scanRseqFilesApi();
      setScan(result);
      setSelected(new Set(result.files.filter(isActionable).map((f) => f.url)));
    } catch (err) {
      notify('error', ui.errorText(err, ui.scanError));
    } finally {
      setBusy(null);
    }
  }, [notify, ui]);

  // Data saved elsewhere (manual upload, review panel): refresh the statuses
  const lastSaved = useRef(savedData(data));
  useEffect(() => {
    const last = lastSaved.current;
    const next = savedData(data);
    if ((Object.keys(next) as Array<keyof typeof next>).every((key) => last[key] === next[key])) return;
    lastSaved.current = next;
    if (scan && busy === null) void runScan();
  }, [data, scan, busy, runScan]);

  const sections = useMemo(
    () =>
      scanSections(ui).map((section) => {
        const files = scan?.files.filter((f) => f.kind === section.kind) ?? [];
        const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0])) as Record<RemoteFileStatus, number>;
        for (const f of files) counts[f.status]++;
        const missing =
          section.kind === 'results'
            ? scan?.missing
            : section.kind === 'standings'
              ? scan?.missingStandings
              : section.kind === 'schedule'
                ? scan?.missingSchedules
                : [];
        return {
          ...section,
          files,
          actionable: files.filter(isActionable),
          others: files.filter((f) => !isActionable(f)),
          counts,
          missing: missing ?? [],
        };
      }),
    [scan, ui]
  );
  const allActionable = useMemo(() => sections.flatMap((s) => s.actionable), [sections]);
  const selectedCount = allActionable.filter((f) => selected.has(f.url)).length;
  const calendarUrls = useMemo(
    () => new Set(scan?.files.filter((f) => f.kind === 'calendar').map((f) => f.url)),
    [scan]
  );
  /** Imports whose summary is worth showing (what changed in the calendar, teams of a schedule). */
  const summaryUrls = useMemo(
    () => new Set(scan?.files.filter((f) => f.kind === 'calendar' || f.kind === 'schedule').map((f) => f.url)),
    [scan]
  );

  const toggle = (url: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });

  const toggleAll = (files: RemoteFile[], select: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const f of files) {
        if (select) next.add(f.url);
        else next.delete(f.url);
      }
      return next;
    });

  const handleImport = async () => {
    const urls = allActionable.filter((f) => selected.has(f.url)).map((f) => f.url);
    if (urls.length === 0) return;
    setBusy('import');
    setOutcomes(null);
    try {
      const res = await importRseqFilesApi(urls);
      setOutcomes(res.outcomes);
      lastSaved.current = savedData(res.data);
      onDataChange(res.data);
      const ok = res.outcomes.filter((o) => o.ok).length;
      const failed = res.outcomes.length - ok;
      const calendar = res.outcomes.find((o) => o.ok && o.summary && calendarUrls.has(o.url));
      const imported = ui.count(ok, tr('fichier importé', 'file imported', 'archivo importado'), tr('fichiers importés', 'files imported', 'archivos importados'));
      const errors = failed ? `, ${failed} ${tr('en erreur', 'failed', 'con errores')}` : '';
      notify(failed ? 'error' : 'success', `${imported}${errors}.${calendar ? ` ${calendar.summary}` : ''}`);
      setBusy(null);
      await runScan();
    } catch (err) {
      notify('error', ui.errorText(err, ui.importError));
      setBusy(null);
    }
  };

  const handleReview = async (file: RemoteFile) => {
    setBusy(file.url);
    try {
      onReview(await parseRseqFileApi(file.url));
    } catch (err) {
      notify('error', ui.errorText(err, ui.fileError));
    } finally {
      setBusy(null);
    }
  };

  const fileRow = (f: RemoteFile, withCheckbox: boolean) => {
    return (
      <tr key={f.url} className="border-t border-slate-100 align-top">
        {withCheckbox && (
          <td className="py-2 pl-3 pr-1">
            <input
              type="checkbox"
              checked={selected.has(f.url)}
              onChange={() => toggle(f.url)}
              aria-label={`${tr('Sélectionner', 'Select', 'Seleccionar')} ${f.fileName}`}
              className="h-4 w-4 rounded border-slate-300"
            />
          </td>
        )}
        <td className="px-3 py-2">
          <div className="font-semibold text-slate-900">{fileTitle(ui, f)}</div>
          <div className="text-xs text-slate-500">{fileDetail(ui, f.kind, f)}</div>
        </td>
        <td className="px-3 py-2">
          <a
            href={f.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 break-all text-xs font-semibold text-sky-700 hover:underline"
          >
            {f.fileName}
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
          <div className="text-xs text-slate-600">{ui.published} {formatDay(ui, f.uploadedAt)}</div>
        </td>
        <td className="px-3 py-2">
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_CLASSES[f.status]}`}>{statusLabels[f.status][0]}</span>
          {f.status === 'update' && f.currentSource && (
            <div className="mt-1 break-all text-xs text-slate-600">
              {ui.current} {f.currentSource.split('/').pop()}
            </div>
          )}
        </td>
        <td className="px-3 py-2 text-right">
          {f.status !== 'superseded' && (
            <button
              onClick={() => handleReview(f)}
              disabled={busy !== null}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {busy === f.url ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
              {ui.review}
            </button>
          )}
        </td>
      </tr>
    );
  };

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <Globe className="h-5 w-5 text-sky-600" />
            {ui.rseqFiles}
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            {ui.scanHint}
          </p>
        </div>
        <button
          onClick={runScan}
          disabled={busy !== null}
          className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50 ${
            scan
              ? 'border border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
              : 'bg-ink text-white shadow-sm hover:bg-ink-hover'
          }`}
        >
          <RefreshCw className={`h-4 w-4 ${busy === 'scan' ? 'animate-spin' : ''}`} />
          {busy === 'scan' ? ui.checking : ui.checkNew}
        </button>
      </div>

      {scan && (
        <div className="mt-5 space-y-5">
          <div className="text-xs text-slate-600">
            {ui.checked} {new Date(scan.checkedAt).toLocaleString(ui.locale, { dateStyle: 'short', timeStyle: 'short' })}
            {scan.method === 'url-probe' ? ui.inferredUrls : ''}
          </div>

          {scan.warnings.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {scan.warnings.map((w, i) => (
                <div key={i}>{w}</div>
              ))}
            </div>
          )}

          {sections.map((section) => {
            const checkedCount = section.actionable.filter((f) => selected.has(f.url)).length;
            const allSelected = checkedCount === section.actionable.length;
            return (
              <section key={section.kind} className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <h4 className="mr-1 text-sm font-extrabold text-slate-800">{section.title}</h4>
                  {STATUS_ORDER.filter((s) => section.counts[s] > 0).map((s) => (
                    <span key={s} className={`rounded-full px-2.5 py-1 font-bold ${STATUS_CLASSES[s]}`}>
                      {ui.count(section.counts[s], ...statusLabels[s]).toLocaleLowerCase(ui.locale)}
                    </span>
                  ))}
                  {section.actionable.length > 0 && (
                    <span role="status" className="ml-auto font-semibold tabular-nums text-slate-700">
                      {tr('Sélection', 'Selected', 'Selección')}{ui.colon} {checkedCount} / {section.actionable.length}
                    </span>
                  )}
                </div>

                {section.actionable.length === 0 ? (
                  section.files.length === 0 && section.noneFound ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm font-semibold text-amber-900">
                      {section.noneFound}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-semibold text-emerald-800">
                      {section.allImported}
                    </div>
                  )
                ) : (
                  <div className="scrollbar-table overflow-x-auto rounded-2xl border border-slate-200">
                    <table aria-label={section.title} className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
                        <tr>
                          <th className="py-2 pl-3 pr-1">
                            <input
                              type="checkbox"
                              ref={(input) => {
                                if (input) input.indeterminate = checkedCount > 0 && !allSelected;
                              }}
                              checked={allSelected}
                              onChange={() => toggleAll(section.actionable, !allSelected)}
                              aria-label={`${tr('Tout sélectionner', 'Select all', 'Seleccionar todo')} (${section.title})`}
                              className="h-4 w-4 rounded border-slate-300"
                            />
                          </th>
                          <th className="px-3 py-2">{section.column}</th>
                          <th className="px-3 py-2">{ui.file}</th>
                          <th className="px-3 py-2">{ui.status}</th>
                          <th className="px-3 py-2" />
                        </tr>
                      </thead>
                      <tbody>{section.actionable.map((f) => fileRow(f, true))}</tbody>
                    </table>
                  </div>
                )}

                {section.others.length > 0 && (
                  <details className="rounded-2xl border border-slate-200">
                    <summary className="cursor-pointer px-3 py-2 text-sm font-bold text-slate-700">
                      {ui.otherFiles} ({section.others.length})
                    </summary>
                    <div className="scrollbar-table overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <tbody>{section.others.map((f) => fileRow(f, false))}</tbody>
                      </table>
                    </div>
                  </details>
                )}

                {section.missing.length > 0 && (
                  <details className="rounded-2xl border border-slate-200">
                    <summary className="cursor-pointer px-3 py-2 text-sm font-bold text-slate-700">
                      {section.missingTitle} ({section.missing.length})
                    </summary>
                    <ul className="space-y-0.5 px-4 pb-3 text-xs text-slate-600">
                      {section.missing.map((m) => (
                        <li key={`${m.divisionId}-${m.date}`}>
                          {ui.division(m.divisionName)} — {fileDetail(ui, section.kind, m)}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>
            );
          })}

          {allActionable.length > 0 && (
            <div className="flex justify-end">
              <button
                onClick={handleImport}
                disabled={busy !== null || selectedCount === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-ink px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-ink-hover disabled:opacity-50"
              >
                {busy === 'import' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {busy === 'import' ? ui.importing : `${tr('Importer la sélection', 'Import selected', 'Importar selección')} (${selectedCount})`}
              </button>
            </div>
          )}

          {outcomes && outcomes.some((o) => !o.ok || o.warnings.length > 0 || summaryUrls.has(o.url)) && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs [overflow-wrap:anywhere]">
              <div className="font-bold text-slate-700">{ui.importDetails}</div>
              <ul className="mt-1 space-y-1">
                {outcomes
                  .filter((o) => !o.ok || o.warnings.length > 0 || summaryUrls.has(o.url))
                  .map((o) => (
                    <li
                      key={o.url}
                      className={!o.ok ? 'text-rose-700' : o.warnings.length > 0 ? 'text-amber-800' : 'text-slate-700'}
                    >
                      <span className="font-semibold">{o.fileName}</span> :{' '}
                      {o.ok
                        ? [summaryUrls.has(o.url) ? o.summary : undefined, ...o.warnings].filter(Boolean).join(' ')
                        : o.error}
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
