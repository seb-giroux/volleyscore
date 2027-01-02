import assert from 'node:assert/strict';
import test from 'node:test';
import type { AppDataBundle } from '../shared/types.js';
import { collectDataUpdates, groupDataUpdates } from '../src/updates.js';

function emptyBundle(overrides: Partial<AppDataBundle> = {}): AppDataBundle {
  return {
    config: { regionName: "RSEQ Cantons-de-l'Est", seasonId: '2026-2027', seasonName: 'Saison 2026-2027' },
    seasons: [],
    schools: [],
    divisions: [
      {
        id: 'benjamin-feminin-d3',
        name: 'Benjamin Féminin D3',
        level: 'Benjamin',
        gender: 'Féminin',
        divisionLabel: 'D3',
        teamCount: 12,
        format: {},
        initialSections: {},
        schedule: [],
      },
      {
        id: 'atome-feminin-d3',
        name: 'Atome Féminin D3',
        level: 'Atome',
        gender: 'Féminin',
        divisionLabel: 'D3',
        teamCount: 8,
        format: {},
        initialSections: {},
        schedule: [],
      },
    ],
    teams: [],
    standings: [],
    tournaments: [],
    schedules: [],
    imports: [],
    ...overrides,
  };
}

test('collects and sorts updates across schedules, calendar, results and standings', () => {
  const bundle = emptyBundle({
    calendarUpdatedAt: '2026-12-30T00:20:40.000Z',
    schedules: [
      {
        id: 'benjamin-feminin-d3__2027-01-09',
        divisionId: 'benjamin-feminin-d3',
        divisionName: 'Benjamin Féminin D3',
        date: '2027-01-09',
        dateLabel: '9 janvier 2027',
        tournamentNumber: 3,
        venues: [],
        importedAt: '2026-12-30T01:06:52.818Z',
      },
    ],
    tournaments: [
      {
        id: 'benjamin-feminin-d3__2026-12-12',
        divisionId: 'benjamin-feminin-d3',
        divisionName: 'Benjamin Féminin D3',
        date: '2026-12-12',
        dateLabel: '12 décembre 2026',
        venueName: 'Le Tandem',
        tournamentNumber: 2,
        sections: [],
        importedAt: '2026-12-29T18:55:41.000Z',
      },
    ],
    standings: [
      {
        divisionId: 'benjamin-feminin-d3',
        divisionName: 'Benjamin Féminin D3',
        tournamentNumber: 2,
        label: 'Classement après 2e tournoi',
        updatedAt: '2026-12-29T18:54:00.000Z',
        rows: [],
      },
    ],
  });

  const updates = collectDataUpdates(bundle);
  assert.deepEqual(
    updates.map((u) => u.kind),
    ['schedule', 'calendar', 'results', 'standings']
  );
  assert.equal(updates[0].divisionName, 'Benjamin Féminin D3');
  assert.equal(updates[0].tournamentNumber, 3);
});

test('falls back to imports log when calendarUpdatedAt is absent', () => {
  const bundle = emptyBundle({
    imports: [
      {
        id: 'imp-1',
        type: 'calendar',
        fileName: 'Master-Calendrier-Saison-26-27.pdf',
        summary: 'Calendrier',
        importedAt: '2026-12-30T00:20:40.000Z',
      },
    ],
  });

  const updates = collectDataUpdates(bundle);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].kind, 'calendar');
  assert.equal(updates[0].at, '2026-12-30T00:20:40.000Z');
});

test('groups nearby imports into batches, sorts inside each batch, and respects maxItems', () => {
  const bundle = emptyBundle({
    calendarUpdatedAt: '2026-12-30T00:20:40.000Z',
    schedules: [
      {
        id: 'benjamin-feminin-d3__2027-01-09',
        divisionId: 'benjamin-feminin-d3',
        divisionName: 'Benjamin Féminin D3',
        date: '2027-01-09',
        dateLabel: '9 janvier 2027',
        tournamentNumber: 3,
        venues: [],
        importedAt: '2026-12-30T01:06:52.818Z',
      },
      {
        id: 'atome-feminin-d3__2027-01-09',
        divisionId: 'atome-feminin-d3',
        divisionName: 'Atome Féminin D3',
        date: '2027-01-09',
        dateLabel: '9 janvier 2027',
        tournamentNumber: 3,
        venues: [],
        importedAt: '2026-12-30T01:06:52.700Z',
      },
    ],
    tournaments: [
      {
        id: 'benjamin-feminin-d3__2026-12-12',
        divisionId: 'benjamin-feminin-d3',
        divisionName: 'Benjamin Féminin D3',
        date: '2026-12-12',
        dateLabel: '12 décembre 2026',
        venueName: 'Le Tandem',
        tournamentNumber: 2,
        sections: [],
        importedAt: '2026-12-29T18:55:41.000Z',
      },
    ],
  });

  const updates = collectDataUpdates(bundle);
  const groups = groupDataUpdates(updates);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].at, '2026-12-30T01:06:52.818Z');
  assert.deepEqual(
    groups[0].items.map((i) => i.divisionId),
    ['atome-feminin-d3', 'benjamin-feminin-d3']
  );
  assert.equal(groups[1].items[0].kind, 'calendar');
  assert.equal(groups[2].items[0].kind, 'results');

  const capped = groupDataUpdates(updates, { maxItems: 2 });
  assert.equal(capped.length, 1);
  assert.equal(capped[0].items.length, 2);
});
