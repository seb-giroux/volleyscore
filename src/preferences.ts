import { useEffect, useState } from 'react';
import type { NameOrder } from '../shared/normalize.js';
import { DEFAULT_LANGUAGE, languageOption, type Language } from '../shared/language.js';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface UserPreferences {
  language: Language;
  theme: ThemePreference;
  nameOrder: NameOrder;
}

// Keep in sync with the inline script in index.html (applies the theme before first paint).
const STORAGE_KEY = 'volleyscore_preferences';

const DEFAULT_PREFERENCES: UserPreferences = { language: DEFAULT_LANGUAGE, theme: 'system', nameOrder: 'school' };

function loadPreferences(): UserPreferences {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Partial<UserPreferences>;
    return {
      language: languageOption(raw.language).id,
      theme: raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : 'system',
      nameOrder:
        raw.nameOrder === 'school' || raw.nameOrder === 'team' ? raw.nameOrder : DEFAULT_PREFERENCES.nameOrder,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

// Browser UI color (status bar on mobile): matches the header --color-brand of each theme, see index.css.
const THEME_COLORS = { light: '#143e37', dark: '#0e221e' };

function applyTheme(theme: ThemePreference) {
  const dark = theme === 'dark' || (theme === 'system' && darkQuery().matches);
  document.documentElement.classList.toggle('dark', dark);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? THEME_COLORS.dark : THEME_COLORS.light);
}

export function usePreferences() {
  const [preferences, setPreferences] = useState<UserPreferences>(loadPreferences);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  }, [preferences]);

  useEffect(() => {
    document.documentElement.lang = languageOption(preferences.language).locale;
  }, [preferences.language]);

  useEffect(() => {
    applyTheme(preferences.theme);
    if (preferences.theme !== 'system') return;
    const query = darkQuery();
    const onChange = () => applyTheme('system');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [preferences.theme]);

  const updatePreferences = (patch: Partial<UserPreferences>) =>
    setPreferences((prev) => ({ ...prev, ...patch }));

  return [preferences, updatePreferences] as const;
}
