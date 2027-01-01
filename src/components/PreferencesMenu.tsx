import { useEffect, useId, useRef, useState } from 'react';
import { Monitor, Moon, Settings2, Sun } from 'lucide-react';
import { LANGUAGES } from '../../shared/language.js';
import { useI18n } from '../i18n.js';
import type { NameOrder } from '../../shared/normalize.js';
import type { ThemePreference, UserPreferences } from '../preferences.js';

interface PreferencesMenuProps {
  preferences: UserPreferences;
  onChange: (patch: Partial<UserPreferences>) => void;
}

const SECTION_LABEL_CLASS = 'text-[10px] font-bold uppercase tracking-wide text-slate-400';

const THEME_OPTIONS: { id: ThemePreference; icon: typeof Sun }[] = [
  { id: 'light', icon: Sun },
  { id: 'dark', icon: Moon },
  { id: 'system', icon: Monitor },
];

export function PreferencesMenu({ preferences, onChange }: PreferencesMenuProps) {
  const ui = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const nameOptions: { id: NameOrder; primary: string; secondary: string }[] = [
    { id: 'school', primary: ui.schoolWord, secondary: ui.teamWord },
    { id: 'team', primary: ui.teamWord, secondary: ui.schoolWord },
  ];

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={ui.preferences}
        title={ui.preferences}
        onClick={() => setOpen((v) => !v)}
        className={`touch-target flex h-11 w-11 items-center justify-center rounded-xl border transition focus:outline-none focus-visible:border-gold-bright focus-visible:ring-2 focus-visible:ring-gold-bright/40 ${
          open
            ? 'border-gold-bright bg-surface text-slate-900 shadow-sm dark:bg-slate-100'
            : 'border-white/15 bg-slate-50 text-slate-700 hover:bg-surface hover:text-slate-900 dark:border-slate-200 dark:bg-slate-100 dark:hover:border-slate-300'
        }`}
      >
        <Settings2 className="h-4.5 w-4.5" />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={ui.preferences}
          className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-6rem)] w-72 max-w-[calc(100vw-2rem)] space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-surface p-4 shadow-xl"
        >
          <div role="group" aria-label={ui.languageLabel}>
            <div className={SECTION_LABEL_CLASS}>{ui.languageLabel}</div>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
              {LANGUAGES.map(({ id, name, locale }) => (
                <button
                  key={id}
                  type="button"
                  lang={locale}
                  aria-pressed={preferences.language === id}
                  onClick={() => onChange({ language: id })}
                  className="touch-target rounded-lg px-1 py-2 text-xs font-bold text-slate-600 transition hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-sky-200 aria-pressed:bg-surface aria-pressed:text-slate-900 aria-pressed:shadow-sm"
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className={SECTION_LABEL_CLASS}>{ui.theme}</div>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
              {THEME_OPTIONS.map(({ id, icon: Icon }) => {
                const active = preferences.theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange({ theme: id })}
                    className={`flex flex-col items-center gap-1 rounded-lg px-2 py-2 text-[11px] font-bold sm:py-1.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-200 ${
                      active ? 'bg-surface text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {ui[id]}
                  </button>
                );
              })}
            </div>
          </div>

          <div role="group" aria-label={ui.nameOrder}>
            <div className={SECTION_LABEL_CLASS}>{ui.nameOrder}</div>
            <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              {nameOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={preferences.nameOrder === option.id}
                  onClick={() => onChange({ nameOrder: option.id })}
                  className="touch-target flex flex-col items-center rounded-lg px-2 py-1.5 leading-tight text-slate-600 transition hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-sky-200 aria-pressed:bg-surface aria-pressed:text-slate-900 aria-pressed:shadow-sm"
                >
                  <span className="text-xs font-bold">{option.primary}</span>
                  <span className="text-[11px] font-normal text-slate-500">{option.secondary}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
