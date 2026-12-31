import assert from 'node:assert/strict';
import test from 'node:test';
import type { ScheduledTournament } from '../shared/types.js';
import { lastRankedTournament } from '../src/utils.js';

const tournament = (date: string, tournamentNumber?: number, isCRS = false): ScheduledTournament => ({
  id: date,
  date,
  dateLabel: date,
  isCRS,
  tournamentNumber,
  venues: [],
});

test('the last ranked tournament is the highest numbered one, not the regional final', () => {
  const schedule = [
    tournament('2027-03-20', undefined, true),
    tournament('2027-01-09', 3),
    tournament('2027-03-14', 5),
    tournament('2026-11-21', 1),
  ];
  assert.equal(lastRankedTournament(schedule)?.date, '2027-03-14');
});

test('a schedule without tournament numbers has no last ranked tournament', () => {
  assert.equal(lastRankedTournament([tournament('2027-02-13', undefined, true), tournament('2027-01-09')]), undefined);
});
