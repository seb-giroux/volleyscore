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

test('a suffix follows the school name, or the team nickname when the team comes first', () => {
  const named = { ...team, suffix: ' (1) ' };
  for (const order of ['school', 'team'] as const) {
    assert.equal(resolveTeam(named, school, order).name, 'Jeanne-Mance (1)');
    const noNickname = { ...school, nickname: '' };
    assert.equal(resolveTeam(named, noNickname, order).displayName, 'Jeanne-Mance (1)');
    assert.equal(resolveTeam(named, noNickname, order).secondaryName, undefined);
  }
  const schoolFirst = resolveTeam(named, school, 'school');
  assert.equal(schoolFirst.displayName, 'Jeanne-Mance (1)');
  assert.equal(schoolFirst.secondaryName, school.nickname);
  assert.equal(resolveTeam(named, { ...school, shortName: 'JM' }, 'school').displayName, 'JM (1)');
  assert.equal(resolveTeam(named, { ...school, shortName: '' }, 'school').displayName, `${school.name} (1)`);
  const teamFirst = resolveTeam(named, school, 'team');
  assert.equal(teamFirst.displayName, 'Les Panthères (1)');
  assert.equal(teamFirst.secondaryName, school.name);
  const cleared = { ...team, suffix: ' ' };
  assert.equal(resolveTeam(cleared, school, 'school').displayName, 'Jeanne-Mance');
  assert.equal(resolveTeam(cleared, school, 'team').displayName, 'Les Panthères');
});

test('a suffixed school name does not repeat the same name on the second line', () => {
  const tandem = { ...school, name: 'École secondaire Le Tandem', shortName: 'Tandem', nickname: 'Tandem' };
  const resolved = resolveTeam({ ...team, suffix: 'Delphine' }, tandem, 'school');
  assert.equal(resolved.displayName, 'Tandem (Delphine)');
  assert.equal(resolved.secondaryName, undefined);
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
