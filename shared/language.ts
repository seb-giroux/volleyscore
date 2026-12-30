export const LANGUAGES = [
  { id: 'fr', name: 'Français', locale: 'fr-CA' },
  { id: 'en', name: 'English', locale: 'en-CA' },
  { id: 'es', name: 'Español', locale: 'es-ES' },
] as const;

export type Language = (typeof LANGUAGES)[number]['id'];
export const DEFAULT_LANGUAGE = LANGUAGES[0].id;

export function languageOption(value: unknown) {
  return LANGUAGES.find(({ id }) => id === value) ?? LANGUAGES[0];
}

/** All three versions are required, including for messages with interpolated values. */
export function translator(language: Language) {
  return (fr: string, en: string, es: string) => language === 'en' ? en : language === 'es' ? es : fr;
}

export type Translate = ReturnType<typeof translator>;

/** Keep official RSEQ age groups, division codes and names outside the standard format intact. */
export function divisionName(name: string, language: Language) {
  if (language === 'fr') return name;
  const tr = translator(language);
  return name
    .replace(/\bFéminin\b/i, tr('Féminin', 'Girls', 'Femenino'))
    .replace(/\bMasculin\b/i, tr('Masculin', 'Boys', 'Masculino'))
    .replace(/\bMixte\b/i, tr('Mixte', 'Coed', 'Mixto'))
    .replace(/\bNiveau (?=\d)/i, tr('Niveau ', 'Level ', 'Nivel '));
}

export function seasonName(name: string, language: Language) {
  if (language === 'fr') return name;
  return name.replace(/^Saison (\d{4}\s*-\s*\d{4})$/i, language === 'en' ? '$1 Season' : 'Temporada $1');
}
