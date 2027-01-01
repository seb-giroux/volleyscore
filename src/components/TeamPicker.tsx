import { useI18n } from '../i18n.js';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import type { Division, ResolvedTeam } from '../../shared/types.js';
import { TeamBadge } from './TeamBadge.js';

export interface TeamGroup {
  division: Division;
  teams: ResolvedTeam[];
}

interface TeamPickerProps {
  groups: TeamGroup[];
  currentDivision?: Division;
  selectedTeam?: ResolvedTeam;
  onSelect: (teamId: string) => void;
}

const HOVER_INTENT_MS = 150;

function teamOptionLabel(team: ResolvedTeam) {
  return team.secondaryName ? `${team.displayName} (${team.secondaryName})` : team.displayName;
}

function centerInColumn(column: HTMLElement, item: HTMLElement) {
  column.scrollTop = item.offsetTop - (column.clientHeight - item.offsetHeight) / 2;
}

export function TeamPicker({ groups, currentDivision, selectedTeam, onSelect }: TeamPickerProps) {
  const ui = useI18n();
  const [open, setOpen] = useState(false);
  const [browsedId, setBrowsedId] = useState<string>();
  // Mobile only: one column at a time (drill-down). Both columns are visible from `sm` up.
  const [mobileStep, setMobileStep] = useState<'levels' | 'teams'>('teams');
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const levelsRef = useRef<HTMLDivElement>(null);
  const teamsRef = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const panelId = useId();

  const followedDivisionId = selectedTeam?.divisionId;
  const followedDivision = groups.find((g) => g.division.id === followedDivisionId)?.division;
  const browsed =
    groups.find((g) => g.division.id === browsedId) ??
    groups.find((g) => g.division.id === (followedDivisionId ?? currentDivision?.id)) ??
    groups[0];

  const openPanel = () => {
    setBrowsedId(followedDivisionId ?? currentDivision?.id);
    setMobileStep('teams');
    setOpen(true);
  };

  const close = (focusTrigger = false) => {
    window.clearTimeout(hoverTimer.current);
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      window.clearTimeout(hoverTimer.current);
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(hoverTimer.current);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const level = levelsRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    if (level && levelsRef.current) centerInColumn(levelsRef.current, level);
    const team =
      teamsRef.current?.querySelector<HTMLElement>('[aria-current="true"]') ??
      teamsRef.current?.querySelector<HTMLElement>('[data-item]');
    team?.focus({ preventScroll: true });
  }, [open]);

  useLayoutEffect(() => {
    const column = teamsRef.current;
    if (!open || !column) return;
    const selected = column.querySelector<HTMLElement>('[aria-current="true"]');
    if (selected) centerInColumn(column, selected);
    else column.scrollTop = 0;
    // The focused team may have been unmounted by the level change: keep focus inside the panel
    if (!rootRef.current?.contains(document.activeElement)) {
      panelRef.current?.focus({ preventScroll: true });
    }
  }, [open, browsed?.division.id, mobileStep]);

  const focusIn = (column: HTMLElement | null, selector: string) =>
    requestAnimationFrame(() =>
      (
        column?.querySelector<HTMLElement>(selector) ??
        column?.querySelector<HTMLElement>('[data-item]')
      )?.focus()
    );

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const active = document.activeElement as HTMLElement | null;
    const column = active?.closest<HTMLElement>('[data-column]');
    if (!active || !column) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = [...column.querySelectorAll<HTMLElement>('[data-item]')];
      const step = e.key === 'ArrowDown' ? 1 : -1;
      items[(items.indexOf(active) + step + items.length) % items.length]?.focus();
    } else if (e.key === 'ArrowRight' && column === levelsRef.current) {
      e.preventDefault();
      setMobileStep('teams');
      focusIn(teamsRef.current, '[aria-current="true"]');
    } else if (e.key === 'ArrowLeft' && column === teamsRef.current) {
      e.preventDefault();
      setMobileStep('levels');
      focusIn(levelsRef.current, '[data-active="true"]');
    }
  };

  const handleLevelPointerEnter = (e: ReactPointerEvent, divisionId: string) => {
    if (e.pointerType !== 'mouse') return;
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setBrowsedId(divisionId), HOVER_INTENT_MS);
  };

  if (groups.length === 0) return null;

  return (
    <div
      ref={rootRef}
      className="relative min-w-0 sm:self-start lg:self-auto"
      onBlur={(e) => {
        // relatedTarget is null when the focused node is unmounted or hidden (level change): ignore
        if (open && e.relatedTarget && !rootRef.current?.contains(e.relatedTarget as Node)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={
          selectedTeam
            ? [followedDivision && ui.division(followedDivision.name), teamOptionLabel(selectedTeam)].filter(Boolean).join(' · ')
            : ui.chooseToFollow
        }
        onClick={() => (open ? close() : openPanel())}
        className={`flex min-h-11 w-full min-w-0 items-center gap-3 rounded-xl border py-1.5 pl-2 pr-3 text-left transition focus:outline-none focus-visible:border-gold-bright focus-visible:ring-2 focus-visible:ring-gold-bright/40 sm:min-w-[240px] sm:max-w-[360px] ${
          open
            ? 'border-gold-bright bg-surface shadow-sm dark:bg-slate-100'
            : selectedTeam
              ? 'border-white/15 bg-slate-50 hover:bg-surface dark:border-slate-200 dark:bg-slate-100 dark:hover:border-slate-300'
              : 'border-gold bg-slate-50 hover:bg-surface dark:border-gold/70 dark:bg-slate-100'
        }`}
      >
        {selectedTeam ? (
          <TeamBadge
            name={selectedTeam.displayName}
            primaryColor={selectedTeam.primaryColor}
            secondaryColor={selectedTeam.secondaryColor}
            size="sm"
          />
        ) : (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gold text-[#143e37]">
            <Star className="h-3.5 w-3.5" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-bold leading-4 text-slate-900">
            {selectedTeam?.displayName ?? ui.chooseTeam}
            {selectedTeam?.secondaryName && (
              <span className="font-medium text-slate-600"> ({selectedTeam.secondaryName})</span>
            )}
          </span>
          <span className="block truncate text-[11px] font-medium leading-3.5 text-slate-500">
            {selectedTeam && followedDivision ? ui.division(followedDivision.name) : ui.myTeam}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && browsed && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={ui.chooseLevel}
          tabIndex={-1}
          onKeyDown={handleKeyDown}
          className="absolute left-0 top-full z-50 mt-2 flex w-[min(40rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-xl focus:outline-none lg:left-auto lg:right-0"
        >
          {/* Level 1: niveaux */}
          <div
            ref={levelsRef}
            data-column
            className={`relative max-h-[min(65dvh,30rem)] w-full overflow-y-auto p-1.5 sm:block sm:w-auto sm:max-w-[18rem] sm:shrink-0 sm:border-r sm:border-slate-100 ${
              mobileStep === 'levels' ? 'block' : 'hidden'
            }`}
          >
            <div className="px-2.5 pb-1 pt-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
              {ui.level}
            </div>
            {groups.map(({ division, teams }) => {
              const isBrowsed = division.id === browsed.division.id;
              const isCurrent = division.id === followedDivisionId;
              return (
                <button
                  key={division.id}
                  type="button"
                  data-item
                  data-active={isBrowsed}
                  onClick={() => {
                    window.clearTimeout(hoverTimer.current);
                    setBrowsedId(division.id);
                    setMobileStep('teams');
                  }}
                  onFocus={() => setBrowsedId(division.id)}
                  onPointerEnter={(e) => handleLevelPointerEnter(e, division.id)}
                  onPointerLeave={() => window.clearTimeout(hoverTimer.current)}
                  className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs font-bold sm:py-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-200 ${
                    isBrowsed ? 'bg-sky-50 text-sky-800' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">{ui.division(division.name)}</span>
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500 ${isCurrent ? '' : 'invisible'}`}
                    title={isCurrent ? ui.followedLevel : undefined}
                  />
                  <span className="shrink-0 text-[10px] font-semibold text-slate-400">
                    {teams.length}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                </button>
              );
            })}
          </div>

          {/* Level 2: équipes du niveau survolé/choisi */}
          <div
            ref={teamsRef}
            data-column
            className={`relative max-h-[min(65dvh,30rem)] min-w-0 flex-1 overflow-y-auto px-1.5 pb-1.5 sm:block ${
              mobileStep === 'teams' ? 'block' : 'hidden'
            }`}
          >
            <div className="sticky top-0 z-10 flex items-center gap-1 bg-surface px-1 pb-1 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  setMobileStep('levels');
                  focusIn(levelsRef.current, '[data-active="true"]');
                }}
                className="touch-target inline-flex items-center gap-0.5 rounded-lg px-2 py-1.5 text-xs font-bold text-sky-700 hover:bg-sky-50 sm:hidden"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                {ui.levels}
              </button>
              <span className="truncate px-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                {ui.division(browsed.division.name)}
              </span>
            </div>
            {browsed.teams.map((team) => {
              const isSelected = team.id === selectedTeam?.id;
              const subtitle = team.secondaryName;
              return (
                <button
                  key={team.id}
                  type="button"
                  data-item
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => {
                    onSelect(team.id);
                    close(true);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition sm:py-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-200 ${
                    isSelected ? 'bg-sky-50' : 'hover:bg-slate-50 focus-visible:bg-slate-50'
                  }`}
                >
                  <TeamBadge
                    name={team.displayName}
                    primaryColor={team.primaryColor}
                    secondaryColor={team.secondaryColor}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span
                      className={`block truncate text-xs font-bold ${
                        isSelected ? 'text-sky-800' : 'text-slate-800'
                      }`}
                    >
                      {team.displayName}
                    </span>
                    {subtitle && (
                      <span className="block truncate text-[11px] font-medium text-slate-500">
                        {subtitle}
                      </span>
                    )}
                  </span>
                  {isSelected && <Check className="h-4 w-4 shrink-0 text-sky-600" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
