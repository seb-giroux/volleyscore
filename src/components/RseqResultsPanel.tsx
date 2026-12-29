import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, ExternalLink, Eye, Globe, LoaderCircle, RefreshCw } from 'lucide-react';
import type {
  AppDataBundle,
  ParsedPdfPayload,
  RemoteImportOutcome,
  RemoteResultFile,
  RemoteResultStatus,
  RemoteResultsScan,
} from '../../shared/types.js';
import { importRseqResultsApi, parseRseqResultApi, scanRseqResultsApi } from '../api.js';

interface RseqResultsPanelProps {
  data: AppDataBundle;
  onDataChange: (next: AppDataBundle) => void;
  onReview: (payload: ParsedPdfPayload) => void;
  notify: (kind: 'success' | 'error', text: string) => void;
}

const STATUS_META: Record<RemoteResultStatus, { label: string; className: string }> = {
  new: { label: 'Nouveau', className: 'bg-emerald-100 text-emerald-800' },
  update: { label: 'Mise à jour', className: 'bg-amber-100 text-amber-800' },
  imported: { label: 'Déjà importé', className: 'bg-slate-100 text-slate-600' },
  superseded: { label: 'Remplacé', className: 'bg-slate-100 text-slate-500' },
  unmatched: { label: 'Non reconnu', className: 'bg-rose-100 text-rose-700' },
};

const COUNT_LABELS: Record<RemoteResultStatus, [string, string]> = {
  new: ['nouveau', 'nouveaux'],
  update: ['mise à jour', 'mises à jour'],
  imported: ['déjà importé', 'déjà importés'],
  superseded: ['remplacé', 'remplacés'],
  unmatched: ['non reconnu', 'non reconnus'],
};

const isActionable = (f: RemoteResultFile) => f.status === 'new' || f.status === 'update';

function formatDay(iso?: string): string {
  if (!iso) return '—';
  return new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-CA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

export function RseqResultsPanel({ data, onDataChange, onReview, notify }: RseqResultsPanelProps) {
  const [scan, setScan] = useState<RemoteResultsScan | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<'scan' | 'import' | string | null>(null);
  const [outcomes, setOutcomes] = useState<RemoteImportOutcome[] | null>(null);

  const runScan = useCallback(async () => {
    setBusy('scan');
    try {
      const result = await scanRseqResultsApi();
      setScan(result);
      setSelected(new Set(result.files.filter(isActionable).map((f) => f.url)));
    } catch (err) {
      notify('error', errorText(err, 'Vérification du site RSEQ impossible.'));
    } finally {
      setBusy(null);
    }
  }, [notify]);

  // Results saved elsewhere (manual upload, review panel): refresh the statuses
  const lastTournaments = useRef(data.tournaments);
  useEffect(() => {
    if (lastTournaments.current === data.tournaments) return;
    lastTournaments.current = data.tournaments;
    if (scan && busy === null) void runScan();
  }, [data.tournaments, scan, busy, runScan]);

  const actionable = useMemo(() => scan?.files.filter(isActionable) ?? [], [scan]);
  const others = useMemo(() => scan?.files.filter((f) => !isActionable(f)) ?? [], [scan]);
  const counts = useMemo(() => {
    const c: Record<RemoteResultStatus, number> = { new: 0, update: 0, imported: 0, superseded: 0, unmatched: 0 };
    for (const f of scan?.files ?? []) c[f.status]++;
    return c;
  }, [scan]);

  const toggle = (url: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });

  const allSelected = actionable.length > 0 && actionable.every((f) => selected.has(f.url));

  const handleImport = async () => {
    const urls = actionable.filter((f) => selected.has(f.url)).map((f) => f.url);
    if (urls.length === 0) return;
    setBusy('import');
    setOutcomes(null);
    try {
      const res = await importRseqResultsApi(urls);
      setOutcomes(res.outcomes);
      lastTournaments.current = res.data.tournaments;
      onDataChange(res.data);
      const ok = res.outcomes.filter((o) => o.ok).length;
      const failed = res.outcomes.length - ok;
      notify(
        failed ? 'error' : 'success',
        `${ok} fichier(s) importé(s)${failed ? `, ${failed} en erreur` : ''}.`
      );
      setBusy(null);
      await runScan();
    } catch (err) {
      notify('error', errorText(err, "Erreur lors de l'import."));
      setBusy(null);
    }
  };

  const handleReview = async (file: RemoteResultFile) => {
    setBusy(file.url);
    try {
      onReview(await parseRseqResultApi(file.url));
    } catch (err) {
      notify('error', errorText(err, "Erreur d'analyse du fichier."));
    } finally {
      setBusy(null);
    }
  };

  const fileRow = (f: RemoteResultFile, withCheckbox: boolean) => {
    const status = STATUS_META[f.status];
    return (
      <tr key={f.url} className="border-t border-slate-100 align-top">
        {withCheckbox && (
          <td className="py-2 pl-3 pr-1">
            <input
              type="checkbox"
              checked={selected.has(f.url)}
              onChange={() => toggle(f.url)}
              aria-label={`Sélectionner ${f.fileName}`}
              className="h-4 w-4 rounded border-slate-300"
            />
          </td>
        )}
        <td className="px-3 py-2">
          <div className="font-semibold text-slate-900">{f.divisionName ?? f.divisionCode}</div>
          <div className="text-xs text-slate-500">
            {formatDay(f.date)}
            {f.tournamentNumber ? ` · tournoi ${f.tournamentNumber}` : ''}
          </div>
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
          <div className="text-[11px] text-slate-400">Publié le {formatDay(f.uploadedAt)}</div>
        </td>
        <td className="px-3 py-2">
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${status.className}`}>{status.label}</span>
          {f.status === 'update' && f.currentSource && (
            <div className="mt-1 break-all text-[11px] text-slate-400">
              Actuel : {f.currentSource.split('/').pop()}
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
              Réviser
            </button>
          )}
        </td>
      </tr>
    );
  };

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-surface p-6 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <Globe className="h-5 w-5 text-sky-600" />
            Résultats publiés sur le site RSEQ
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Recherche toutes les feuilles de résultats de la saison dans la médiathèque du site RSEQ, y
            compris celles qui ne sont plus affichées sur la page volleyball.
          </p>
        </div>
        <button
          onClick={runScan}
          disabled={busy !== null}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-sky-700 dark:hover:bg-sky-500 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${busy === 'scan' ? 'animate-spin' : ''}`} />
          {busy === 'scan' ? 'Vérification…' : 'Vérifier les nouveaux fichiers'}
        </button>
      </div>

      {scan && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(['new', 'update', 'imported', 'superseded', 'unmatched'] as const)
              .filter((s) => counts[s] > 0)
              .map((s) => (
                <span key={s} className={`rounded-full px-2.5 py-1 font-bold ${STATUS_META[s].className}`}>
                  {counts[s]} {COUNT_LABELS[s][counts[s] > 1 ? 1 : 0]}
                </span>
              ))}
            <span className="text-slate-400">
              Vérifié le {new Date(scan.checkedAt).toLocaleString('fr-CA', { dateStyle: 'short', timeStyle: 'short' })}
              {scan.method === 'url-probe' ? ' · adresses déduites du calendrier' : ''}
            </span>
          </div>

          {scan.warnings.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {scan.warnings.map((w, i) => (
                <div key={i}>{w}</div>
              ))}
            </div>
          )}

          {actionable.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-semibold text-emerald-800">
              Tous les résultats publiés sont déjà importés.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pl-3 pr-1">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={() =>
                          setSelected(allSelected ? new Set() : new Set(actionable.map((f) => f.url)))
                        }
                        aria-label="Tout sélectionner"
                        className="h-4 w-4 rounded border-slate-300"
                      />
                    </th>
                    <th className="px-3 py-2">Tournoi</th>
                    <th className="px-3 py-2">Fichier</th>
                    <th className="px-3 py-2">Statut</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>{actionable.map((f) => fileRow(f, true))}</tbody>
              </table>
            </div>
          )}

          {actionable.length > 0 && (
            <div className="flex justify-end">
              <button
                onClick={handleImport}
                disabled={busy !== null || selected.size === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 dark:hover:bg-emerald-500 disabled:opacity-50"
              >
                {busy === 'import' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {busy === 'import'
                  ? 'Import en cours…'
                  : `Importer la sélection (${actionable.filter((f) => selected.has(f.url)).length})`}
              </button>
            </div>
          )}

          {outcomes && outcomes.some((o) => !o.ok || o.warnings.length > 0) && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="font-bold text-slate-700">Détails de l'import</div>
              <ul className="mt-1 space-y-1">
                {outcomes
                  .filter((o) => !o.ok || o.warnings.length > 0)
                  .map((o) => (
                    <li key={o.url} className={o.ok ? 'text-amber-800' : 'text-rose-700'}>
                      <span className="font-semibold">{o.fileName}</span> : {o.ok ? o.warnings.join(' ') : o.error}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {others.length > 0 && (
            <details className="rounded-2xl border border-slate-200">
              <summary className="cursor-pointer px-3 py-2 text-sm font-bold text-slate-700">
                Autres fichiers ({others.length})
              </summary>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <tbody>{others.map((f) => fileRow(f, false))}</tbody>
                </table>
              </div>
            </details>
          )}

          {scan.missing.length > 0 && (
            <details className="rounded-2xl border border-slate-200">
              <summary className="cursor-pointer px-3 py-2 text-sm font-bold text-slate-700">
                Tournois passés sans résultats publiés ({scan.missing.length})
              </summary>
              <ul className="space-y-0.5 px-4 pb-3 text-xs text-slate-600">
                {scan.missing.map((m) => (
                  <li key={`${m.divisionId}-${m.date}`}>
                    {m.divisionName} — {formatDay(m.date)}
                    {m.tournamentNumber ? ` (tournoi ${m.tournamentNumber})` : ''}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
