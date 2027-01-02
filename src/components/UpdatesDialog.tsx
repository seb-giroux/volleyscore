import { useId, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronRight,
  Clock,
  History,
  ListOrdered,
  Trophy,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { AppDataBundle, Division, ResolvedTeam } from '../../shared/types.js';
import { useI18n } from '../i18n.js';
import { buildHref, handleLinkClick } from '../router.js';
import {
  collectDataUpdates,
  DEFAULT_MAX_UPDATES,
  groupDataUpdates,
  type DataUpdateItem,
  type DataUpdateKind,
} from '../updates.js';

interface UpdatesDialogProps {
  data: AppDataBundle;
  filterDivision?: Division;
  savedTeam?: ResolvedTeam;
  onDismiss: () => void;
}

const KIND_BADGE: Record<DataUpdateKind, string> = {
  calendar: 'bg-indigo-100 text-indigo-800',
  schedule: 'bg-sky-100 text-sky-800',
  results: 'bg-emerald-100 text-emerald-800',
  standings: 'bg-amber-100 text-amber-800',
};

const KIND_ICON: Record<DataUpdateKind, LucideIcon> = {
  calendar: CalendarDays,
  schedule: Clock,
  results: Trophy,
  standings: ListOrdered,
};

function showDialog(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  dialog.showModal();
  return () => dialog.close();
}

export function UpdatesDialog({
  data,
  filterDivision,
  savedTeam,
  onDismiss,
}: UpdatesDialogProps) {
  const ui = useI18n();
  const titleId = useId();
  const [scope, setScope] = useState<'all' | 'division'>(filterDivision ? 'division' : 'all');

  const allUpdates = useMemo(() => collectDataUpdates(data), [data]);
  const filtered = useMemo(
    () =>
      scope === 'division' && filterDivision
        ? allUpdates.filter((u) => u.kind === 'calendar' || u.divisionId === filterDivision.id)
        : allUpdates,
    [allUpdates, scope, filterDivision]
  );
  const groups = useMemo(
    () => groupDataUpdates(filtered, { maxItems: DEFAULT_MAX_UPDATES }),
    [filtered]
  );
  const truncated = filtered.length > DEFAULT_MAX_UPDATES;

  const itemHref = (item: DataUpdateItem): string | undefined => {
    if (!item.divisionId) return undefined;
    const teamId = savedTeam?.divisionId === item.divisionId ? savedTeam.id : undefined;
    if (item.kind === 'standings') return buildHref('standings', item.divisionId, teamId);
    if (item.kind === 'results' || item.kind === 'schedule') {
      return buildHref('tournaments', item.divisionId, teamId, item.date);
    }
    return undefined;
  };

  const itemDetail = (item: DataUpdateItem): string | undefined => {
    if (item.kind === 'calendar') return ui.season(data.config.seasonName);
    if (item.kind === 'standings') {
      if (item.standingsLabel) return ui.afterTournament(item.standingsLabel);
      if (item.tournamentNumber) {
        const ordinal = item.tournamentNumber === 1 ? '1er' : `${item.tournamentNumber}e`;
        return ui.afterTournament(`Classement après ${ordinal} tournoi`);
      }
      return undefined;
    }
    const parts = [
      item.tournamentNumber ? `${ui.tournament} #${item.tournamentNumber}` : undefined,
      item.date ? ui.shortDate(item.date) : item.dateLabel,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(' · ') : undefined;
  };

  return (
    <dialog
      ref={showDialog}
      aria-labelledby={titleId}
      onCancel={onDismiss}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onDismiss();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100%-2rem))] overflow-hidden rounded-3xl border border-slate-200 bg-surface text-slate-900 shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <div className="h-1.5 shrink-0 bg-brand" />

        {/* Header */}
        <div className="shrink-0 border-b border-slate-200/80 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <History className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-lg font-extrabold tracking-tight sm:text-xl">
                {ui.recentUpdates}
              </h2>
              <p className="text-xs font-medium text-slate-500">
                {data.config.regionName} · {ui.season(data.config.seasonName)}
              </p>
            </div>
            <button
              type="button"
              aria-label={ui.close}
              onClick={onDismiss}
              className="touch-target rounded-full bg-slate-100 p-2 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {filterDivision && (
            <div className="mt-4 flex justify-center">
              <div
                role="group"
                aria-label={ui.level}
                className="inline-flex max-w-full rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-bold"
              >
                <button
                  type="button"
                  aria-pressed={scope === 'division'}
                  onClick={() => setScope('division')}
                  className={`truncate rounded-lg px-3 py-1.5 transition ${
                    scope === 'division'
                      ? 'bg-surface text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ui.division(filterDivision.name)}
                </button>
                <button
                  type="button"
                  aria-pressed={scope === 'all'}
                  onClick={() => setScope('all')}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    scope === 'all'
                      ? 'bg-surface text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ui.allCategories}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable updates list */}
        <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5">
          {groups.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {scope === 'division' ? ui.noUpdatesInCategory : ui.noUpdatesYet}
            </p>
          ) : (
            groups.map((group) => (
              <section key={group.at} className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-xs font-bold tracking-wide text-slate-500">
                    <time dateTime={group.at}>{ui.dateTime(group.at)}</time>
                  </h3>
                  {group.items.length > 1 && (
                    <span className="text-[11px] font-semibold tabular-nums text-slate-400">
                      {group.items.length}
                    </span>
                  )}
                </div>

                <ul className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70">
                  {group.items.map((item) => {
                    const href = itemHref(item);
                    const divisionLabel = item.divisionName ? ui.division(item.divisionName) : undefined;
                    const detail = itemDetail(item);
                    const primary =
                      item.kind === 'calendar'
                        ? ui.masterCalendar
                        : detail ?? divisionLabel ?? '';
                    const secondary =
                      item.kind === 'calendar'
                        ? detail
                        : detail
                          ? divisionLabel
                          : undefined;
                    const KindIcon = KIND_ICON[item.kind];
                    const inner = (
                      <>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-slate-900">
                            {primary}
                          </div>
                          {secondary && (
                            <div className="truncate text-xs text-slate-500">{secondary}</div>
                          )}
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold ${KIND_BADGE[item.kind]}`}
                        >
                          <KindIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{ui.updateKinds[item.kind]}</span>
                        </span>
                        {href && (
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-700"
                            aria-hidden="true"
                          />
                        )}
                      </>
                    );

                    return (
                      <li key={item.id}>
                        {href ? (
                          <a
                            href={href}
                            onClick={(e) => {
                              handleLinkClick(e, href);
                              if (e.defaultPrevented) onDismiss();
                            }}
                            className="group flex items-center gap-3 px-3.5 py-2.5 transition hover:bg-slate-100/80"
                          >
                            {inner}
                          </a>
                        ) : (
                          <div className="flex items-center gap-3 px-3.5 py-2.5">{inner}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}

          {truncated && (
            <p className="pt-1 text-center text-xs text-slate-400">
              {ui.showingRecentUpdates(DEFAULT_MAX_UPDATES)}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
