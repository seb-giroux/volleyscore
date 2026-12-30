import assert from 'node:assert/strict';
import test from 'node:test';
import { languageOption } from '../shared/language.js';
import { pageMeta, type SeoData } from '../shared/seo.js';
import type { Division } from '../shared/types.js';
import { createI18n } from '../src/i18n.js';
import { getQualificationCutoff, venueSectionLetters } from '../src/utils.js';

const fr = createI18n('fr');
const en = createI18n('en');
const es = createI18n('es');

test('old or unsupported preferences select French, not the system language', () => {
  for (const value of [undefined, null, 'de', 'en-US', 1, {}]) {
    assert.equal(languageOption(value).id, 'fr');
  }
  assert.equal(languageOption('en').locale, 'en-CA');
  assert.equal(languageOption('es').locale, 'es-ES');
});

test('localizes a tournament day and court time without moving them across time zones', () => {
  const day = { date: '2027-01-09', dateLabel: 'samedi 9 janvier 2027' };
  assert.equal(fr.date(day), day.dateLabel);
  assert.match(en.date(day), /Saturday.*January 9, 2027/);
  assert.match(es.date(day), /sábado.*9 de enero de 2027/);
  assert.equal(en.gameTime('12:05'), '12:05 PM');
  assert.equal(en.gameTime('15:55'), '3:55 PM');
  assert.equal(fr.gameTime('09:00'), '9 h 00');
  assert.equal(es.gameTime('09:00'), '9:00');
  assert.equal(es.court('Terrain 2'), 'Cancha 2');
  assert.equal(en.court('Terrain 2'), 'Court 2');
});

test('uses volleyball terminology, local counts, ranks and decimal separators', () => {
  assert.equal(en.teamCount(0), '0 teams');
  assert.equal(es.teamCount(1), '1 equipo');
  assert.equal(es.teamCount(2), '2 equipos');
  assert.equal(fr.teamCount(0), '0 équipe');
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21].map(n => en.ordinal(n)),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st']);
  assert.equal(en.seed('1er B'), '1st B');
  assert.equal(es.seed('A2'), 'A2');
  assert.equal(es.finalLabel('Finale 3e–4e place'), es.placement(3, 4));
  assert.equal(en.ratio(0.5), '0.5000');
  assert.equal(es.ratio(0.5), '0,5000');
  assert.equal(fr.ratio(0.5), '0,5000');
});

test('translates known calendar text without rewriting RSEQ rules or custom labels', () => {
  const pools = 'Section A, B et C';
  const rule = '4 premières équipes au classement';
  assert.equal(en.calendar(pools), 'Pools A, B and C');
  assert.equal(es.calendar(pools), 'Grupos A, B y C');
  assert.equal(es.calendar('Section x, x, x, et x'), '4 grupos por confirmar');
  assert.equal(es.calendar(rule), 'Los 4 primeros de la clasificación');
  assert.equal(en.calendar('Progression-régression deux équipes par section'), 'Promotion and relegation: two teams per pool');
  assert.equal(fr.calendar(rule), rule);
  assert.equal(getQualificationCutoff(rule), 4);
  assert.deepEqual(venueSectionLetters(pools), ['A', 'B', 'C']);
  assert.equal(es.calendar('Règle spéciale : École des Deux-Rives'), 'Règle spéciale : École des Deux-Rives');
  assert.equal(en.standingsLabel('Classement après 2e tournoi'), 'Standings after tournament 2');
  assert.equal(en.standingsLabel('Classement provisoire'), 'Classement provisoire');
});

test('localizes metadata and category names while keeping the original shareable URL', () => {
  const division: Division = {
    id: 'cadet-feminin-d4-niveau-1', level: 'Cadet', gender: 'Féminin', divisionLabel: 'D4 Niveau 1',
    name: 'Cadet Féminin D4 Niveau 1', format: {}, initialSections: {}, teamCount: 0, schedule: [],
  };
  const data: SeoData = {
    config: { regionName: "RSEQ Cantons-de-l'Est", seasonName: 'Saison 2026-2027', seasonId: '2026-2027' },
    divisions: [division], teams: [], schools: [],
  };
  const page = { kind: 'standings', division } as const;
  const original = pageMeta(page, data);
  const english = pageMeta(page, data, 'en');
  const spanish = pageMeta(page, data, 'es');
  assert.match(original.title, /Classement · Cadet Féminin D4 Niveau 1/);
  assert.match(english.title, /Standings · Cadet Girls D4 Level 1/);
  assert.match(spanish.title, /Clasificación · Cadet Femenino D4 Nivel 1/);
  assert.match(spanish.description, /juego limpio/);
  assert.equal(english.path, original.path);
  assert.equal(spanish.path, original.path);
  assert.equal(division.name, 'Cadet Féminin D4 Niveau 1');
});
