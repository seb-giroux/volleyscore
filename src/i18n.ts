import { createContext, useContext } from 'react';
import {
  DEFAULT_LANGUAGE,
  divisionName,
  languageOption,
  seasonName,
  translator,
  type Language,
} from '../shared/language.js';
import type { School } from '../shared/types.js';
import { messages } from './messages.js';
import { calendarText } from './rseqLabels.js';

const STANDINGS_LABEL = /^Classement après ((\d+)(?:er|e)) tournoi$/i;

export function createI18n(language: Language) {
  const { locale } = languageOption(language);
  const tr = translator(language);
  const labels = messages(tr);
  const plural = new Intl.PluralRules(locale);
  const ordinalSuffix = new Intl.PluralRules('en', { type: 'ordinal' });
  const list = new Intl.ListFormat(locale);
  const ratio = new Intl.NumberFormat(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  const shortDate = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
  const longDate = new Intl.DateTimeFormat(locale, { dateStyle: 'long' });
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' });
  const count = (n: number, one: string, other: string) => `${n} ${plural.select(n) === 'one' ? one : other}`;
  const teamCount = (n: number) => count(n, tr('équipe', 'team', 'equipo'), tr('équipes', 'teams', 'equipos'));
  const ordinal = (n: number, place = false) => {
    if (language === 'fr') return `${n}${n === 1 ? (place ? 're' : 'er') : 'e'}`;
    if (language === 'es') return `${n}.º`;
    const suffix = ordinalSuffix.select(n);
    return `${n}${suffix === 'one' ? 'st' : suffix === 'two' ? 'nd' : suffix === 'few' ? 'rd' : 'th'}`;
  };
  const placement = (low: number, high: number) => {
    const range = `${ordinal(low, true)}–${ordinal(high, true)}`;
    return tr(`Finale ${range} place`, `${range} place match`, `Final: ${ordinal(low)} contra ${ordinal(high)}`);
  };
  const sections = (names: string[]) => {
    const prefix = names.length > 1 ? tr('Sections', 'Pools', 'Grupos') : labels.section;
    return `${prefix} ${list.format(names)}`.trim();
  };
  const calendar = calendarText(language, tr, teamCount, sections);

  return {
    ...labels,
    language, locale, tr, count, teamCount, ordinal, placement, sections, calendar,
    colon: tr(' :', ':', ':'),
    division: (name: string) => divisionName(name, language),
    season: (name: string) => seasonName(name, language),
    found: (n: number) => count(n, tr('équipe trouvée', 'team found', 'equipo encontrado'), tr('équipes trouvées', 'teams found', 'equipos encontrados')),
    ratio: ratio.format,
    address(school: School) {
      const parts = [school.address, school.city, school.postalCode].filter(Boolean);
      return parts.join(', ') || tr('Adresse non renseignée', 'Address not provided', 'Dirección no disponible');
    },
    dateTime(iso: string) {
      const date = new Date(iso);
      return Number.isNaN(date.getTime()) ? iso : dateTime.format(date);
    },
    // Tournament dates and court times are local wall-clock values, not UTC timestamps.
    shortDate(iso: string) {
      const date = new Date(`${iso}T12:00:00`);
      return Number.isNaN(date.getTime()) ? iso : shortDate.format(date);
    },
    date({ date, dateLabel }: { date: string; dateLabel: string }) {
      if (language === 'fr' && dateLabel) return dateLabel;
      const day = new Date(`${date}T12:00:00`);
      if (Number.isNaN(day.getTime())) return calendar(dateLabel || date);
      const withWeekday = /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/i.test(dateLabel);
      return (withWeekday ? fullDate : longDate).format(day);
    },
    gameTime(time: string) {
      const m = /^(\d{1,2}):(\d{2})$/.exec(time);
      if (!m) return time;
      const h = Number(m[1]);
      return tr(`${h} h ${m[2]}`, `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`, `${h}:${m[2]}`);
    },
    court: (name: string) => name.replace(/^Terrain\b/i, tr('Terrain', 'Court', 'Cancha')),
    seed: (text: string) => language === 'fr' ? text : text.replace(/^(\d+)(?:er|e|re)\b/, (_, rank) => ordinal(Number(rank))),
    finalLabel(label: string) {
      const ranks = /^Finale (\d+)(?:re|er|e)[–-](\d+)e(?: place)?$/i.exec(label);
      return ranks && language !== 'fr' ? placement(Number(ranks[1]), Number(ranks[2])) : label;
    },
    standingsLabel(label: string) {
      const match = STANDINGS_LABEL.exec(label);
      return match ? tr(label, `Standings after tournament ${match[2]}`, `Clasificación tras el torneo ${match[2]}`) : label;
    },
    afterTournament(label: string) {
      const match = STANDINGS_LABEL.exec(label);
      return match ? tr(`Après le ${match[1]} tournoi`, `After tournament ${match[2]}`, `Tras el torneo ${match[2]}`) : label;
    },
  };
}

export type I18n = ReturnType<typeof createI18n>;
export const LanguageContext = createContext(createI18n(DEFAULT_LANGUAGE));
export const useI18n = () => useContext(LanguageContext);
