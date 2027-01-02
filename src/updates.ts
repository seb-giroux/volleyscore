import type { AppDataBundle } from '../shared/types.js';

export type DataUpdateKind = 'calendar' | 'schedule' | 'results' | 'standings';

export interface DataUpdateItem {
  id: string;
  kind: DataUpdateKind;
  at: string;
  divisionId?: string;
  divisionName?: string;
  date?: string;
  dateLabel?: string;
  tournamentNumber?: number;
  standingsLabel?: string;
}

export interface DataUpdateGroup {
  /** Timestamp of the latest item in the update batch (ISO string). */
  at: string;
  items: DataUpdateItem[];
}

const KIND_ORDER: Record<DataUpdateKind, number> = {
  calendar: 0,
  schedule: 1,
  results: 2,
  standings: 3,
};

/** Imports within this gap are grouped into a single update session. */
export const DEFAULT_GROUP_WINDOW_MS = 15 * 60 * 1000;
export const DEFAULT_MAX_UPDATES = 50;

function validTime(iso?: string): number | undefined {
  if (!iso) return undefined;
  const time = Date.parse(iso);
  return Number.isFinite(time) ? time : undefined;
}

function compareItemsInGroup(a: DataUpdateItem, b: DataUpdateItem): number {
  return (
    KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
    (a.divisionName ?? '').localeCompare(b.divisionName ?? '', 'fr') ||
    (b.date ?? '').localeCompare(a.date ?? '') ||
    (b.tournamentNumber ?? 0) - (a.tournamentNumber ?? 0) ||
    a.id.localeCompare(b.id)
  );
}

/**
 * Extracts structured, localizable update entries from the data bundle (tournaments, standings,
 * upcoming schedules, and the latest master calendar import), sorted newest first.
 */
export function collectDataUpdates(data: AppDataBundle): DataUpdateItem[] {
  const divisionNames = new Map(data.divisions.map((d) => [d.id, d.name]));
  const items: Array<{ item: DataUpdateItem; time: number }> = [];

  const push = (item: DataUpdateItem) => {
    const time = validTime(item.at);
    if (time === undefined) return;
    items.push({ item, time });
  };

  for (const t of data.tournaments) {
    push({
      id: `results:${t.id}`,
      kind: 'results',
      at: t.importedAt,
      divisionId: t.divisionId,
      divisionName: divisionNames.get(t.divisionId) ?? t.divisionName,
      date: t.date,
      dateLabel: t.dateLabel,
      tournamentNumber: t.tournamentNumber,
    });
  }

  for (const s of data.standings) {
    push({
      id: `standings:${s.divisionId}#${s.tournamentNumber}`,
      kind: 'standings',
      at: s.updatedAt,
      divisionId: s.divisionId,
      divisionName: divisionNames.get(s.divisionId) ?? s.divisionName,
      tournamentNumber: s.tournamentNumber,
      standingsLabel: s.label,
    });
  }

  for (const sc of data.schedules ?? []) {
    push({
      id: `schedule:${sc.id}`,
      kind: 'schedule',
      at: sc.importedAt,
      divisionId: sc.divisionId,
      divisionName: divisionNames.get(sc.divisionId) ?? sc.divisionName,
      date: sc.date,
      dateLabel: sc.dateLabel,
      tournamentNumber: sc.tournamentNumber,
    });
  }

  const calendarAt =
    data.calendarUpdatedAt ??
    data.imports
      ?.filter((i) => i.type === 'calendar')
      .reduce<string | undefined>((latest, i) => {
        const time = validTime(i.importedAt);
        const latestTime = validTime(latest);
        return time !== undefined && (latestTime === undefined || time > latestTime) ? i.importedAt : latest;
      }, undefined);

  if (calendarAt) {
    push({
      id: `calendar:${calendarAt}`,
      kind: 'calendar',
      at: calendarAt,
    });
  }

  items.sort(
    (a, b) => b.time - a.time || compareItemsInGroup(a.item, b.item)
  );
  return items.map((entry) => entry.item);
}

/**
 * Groups newest-first updates that happened within `windowMs` of each other into batches, keeping
 * at most `maxItems` updates total.
 */
export function groupDataUpdates(
  items: DataUpdateItem[],
  options: { maxItems?: number; windowMs?: number } = {}
): DataUpdateGroup[] {
  const maxItems = options.maxItems ?? DEFAULT_MAX_UPDATES;
  const windowMs = options.windowMs ?? DEFAULT_GROUP_WINDOW_MS;
  const sliced = items.slice(0, maxItems);
  const groups: Array<{ at: string; lastTime: number; items: DataUpdateItem[] }> = [];

  for (const item of sliced) {
    const time = validTime(item.at);
    if (time === undefined) continue;
    const current = groups[groups.length - 1];
    if (current && current.lastTime - time <= windowMs) {
      current.items.push(item);
      current.lastTime = time;
    } else {
      groups.push({ at: item.at, lastTime: time, items: [item] });
    }
  }

  return groups.map(({ at, items: groupItems }) => ({
    at,
    items: [...groupItems].sort(compareItemsInGroup),
  }));
}
