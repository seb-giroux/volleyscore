import assert from 'node:assert/strict';
import test from 'node:test';
import type { FinalMatchResult, TournamentResult } from '../shared/types.js';
import { findTeamResult, sectionPlace } from '../src/utils.js';

const final = (label: string, teamAName: string, teamBName: string, winnerSide?: 'A' | 'B'): FinalMatchResult => ({
  id: label,
  label,
  teamASeedLabel: '',
  teamBSeedLabel: '',
  teamAName,
  teamBName,
  sets: [],
  winnerSide,
});
const is = (name: string) => (_id: string | undefined, other: string) => other === name;

test('a final decides the place, whatever the preliminary rank', () => {
  const section = {
    finals: [final('Finale 1re–2e place', 'Alpha', 'Bravo', 'B'), final('Finale 3e–4e place', 'Charlie', 'Delta', 'A')],
  };
  assert.equal(sectionPlace(section, 2, is('Bravo')), 1);
  assert.equal(sectionPlace(section, 1, is('Alpha')), 2);
  assert.equal(sectionPlace(section, 3, is('Charlie')), 3);
  assert.equal(sectionPlace(section, 4, is('Delta')), 4);
});

test('without a final, the preliminary rank is the place, unless a final decides that rank', () => {
  assert.equal(sectionPlace({ finals: [] }, 5, is('Echo')), 5);
  assert.equal(sectionPlace({ finals: [final('Finale 1re–2e place', 'Alpha', 'Bravo', 'A')] }, 3, is('Charlie')), 3);
  assert.equal(sectionPlace({ finals: [final('Finale 3e–4e place', 'Charlie', 'Delta', 'A')] }, 3, is('Echo')), undefined);
});

test('a final without a winner, or a sheet without ranks, leaves the place unknown', () => {
  assert.equal(sectionPlace({ finals: [final('Finale 1re–2e place', 'Alpha', 'Bravo')] }, 1, is('Alpha')), undefined);
  assert.equal(sectionPlace({ finals: [] }, 0, is('Echo')), undefined);
});

test('a team preview uses the most recent tournament actually played and its section final', () => {
  const tournament = (date: string, teamName: string): TournamentResult => ({
    id: date, date, dateLabel: date, divisionId: 'd3', divisionName: 'D3', venueName: 'Gym', importedAt: date,
    sections: [{
      sectionName: 'B',
      teams: [{
        teamName, rank: 2, slot: 1, setsWon: 3, setsLost: 1,
        pointsFor: 90, pointsAgainst: 75, pointsRatio: 1.2, ethics: 4,
      }],
      matches: [],
      finals: [final('Finale 1re–2e place', 'Alpha', teamName, 'B')],
    }],
  });
  const results = [
    tournament('2026-12-12', 'Charlie'),
    tournament('2026-11-21', 'Bravo'),
    tournament('2026-11-01', 'Bravo'),
  ];
  const latest = findTeamResult(results, is('Bravo'));
  assert.equal(latest?.tournament.date, '2026-11-21');
  assert.equal(latest?.row.rank, 2);
  assert.equal(latest?.place, 1);
  assert.equal(findTeamResult(results, is('Delta')), undefined);
});
