import assert from 'node:assert/strict';
import test from 'node:test';
import { linkTeamToSchool, matchTeamInDivision, resolveTeam } from '../shared/normalize.js';
import type { School, Team } from '../shared/types.js';

const school: School = {
  id: 'jeanne-mance',
  name: 'École secondaire Jeanne-Mance',
  shortName: 'Jeanne-Mance',
  nickname: 'Les Panthères',
  aliases: ['É.S. Jeanne-Mance'],
  address: '',
  city: '',
  primaryColor: '#265599',
  secondaryColor: '#ffffff',
};
const team: Team = { id: 'a', divisionId: 'd3', schoolId: school.id, aliases: [] };

test('a suffix follows the current school name in either display order', () => {
  const named = { ...team, suffix: ' (1) ' };
  for (const order of ['school', 'team'] as const) {
    const resolved = resolveTeam(named, school, order);
    assert.equal(resolved.displayName, 'Jeanne-Mance (1)');
    assert.equal(resolved.secondaryName, undefined);
    assert.equal(resolveTeam(named, { ...school, shortName: 'JM' }, order).displayName, 'JM (1)');
    assert.equal(resolveTeam(named, { ...school, shortName: '' }, order).displayName, `${school.name} (1)`);
  }
  const cleared = { ...team, suffix: ' ' };
  assert.equal(resolveTeam(cleared, school, 'school').displayName, 'Jeanne-Mance');
  assert.equal(resolveTeam(cleared, school, 'team').displayName, 'Les Panthères');
});

test('linking a legacy name keeps the full PDF alias and only the suffix after the longest prefix', () => {
  const name = 'É.S. Jeanne-Mance Nord (Marie-Ève L.)';
  const campus = { ...school, aliases: [...school.aliases, 'É.S. Jeanne-Mance Nord'] };
  const linked = linkTeamToSchool({ ...team, name, aliases: ['JM Nord'] }, campus);
  assert.deepEqual(linked, { ...team, suffix: 'Marie-Ève L.', aliases: ['JM Nord', name] });
  assert.deepEqual(linkTeamToSchool(linked, campus), linked);
  assert.equal(linkTeamToSchool({ ...team, name: 'Jeanne-Mance' }, school).suffix, undefined);
});

test('a bare school name cannot select one of several suffixed teams', () => {
  const teams = ['3A', '3B'].map((suffix) => ({ ...team, id: suffix, suffix }));
  const match = (raw: string) => matchTeamInDivision(raw, team.divisionId, teams, [school])?.id;
  assert.equal(match('É.S. Jeanne-Mance'), undefined);
  assert.equal(match('É.S. Jeanne-Mance 3B'), '3B');
  assert.equal(match('Jeanne-Mance (3A)'), '3A');
  assert.equal(match('Jeanne-Mance 3'), undefined);
});
