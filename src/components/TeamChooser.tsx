import { useI18n } from '../i18n.js';
import { useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Search,
  Star,
  Volleyball,
  X,
} from 'lucide-react';
import type { NameOrder } from '../../shared/normalize.js';
import type { Division, ResolvedTeam, School } from '../../shared/types.js';
import { handleLinkClick } from '../router.js';
import { TeamBadge } from './TeamBadge.js';
import type { TeamGroup } from './TeamPicker.js';

type Mode = 'schools' | 'divisions';

const MAX_RESULTS = 50;

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

interface ChooserNames {
  primary: string;
  secondary?: string;
  /** Under a school heading, which already gives the school name. */
  inSchool?: string;
}

/**
 * Visitors look for the school they know, so the chooser gives its full name rather than its
 * short name ("Collège Mont Notre-Dame", not "Le Mont"). A team with its own name keeps it.
 */
function chooserNames(team: ResolvedTeam, school: School | undefined, order: NameOrder): ChooserNames {
  if (!school || (!team.suffix && team.name !== school.name)) {
    return { primary: team.displayName, secondary: team.secondaryName, inSchool: team.displayName };
  }
  const withSuffix = (name: string) => (team.suffix ? `${name} (${team.suffix})` : name);
  const schoolName = withSuffix(school.name);
  const teamName = team.nickname ? withSuffix(team.nickname) : undefined;
  const [primary, secondary] =
    order === 'team' && teamName ? [teamName, school.name] : [schoolName, team.nickname];
  return {
    primary,
    secondary: secondary !== primary ? secondary : undefined,
    inSchool: teamName ?? (team.suffix ? schoolName : undefined),
  };
}

interface Entry {
  team: ResolvedTeam;
  division: Division;
  divisionIndex: number;
  school?: School;
  names: ChooserNames;
  haystack: string;
}

interface TeamChooserProps {
  regionName: string;
  groups: TeamGroup[];
  schools: School[];
  nameOrder: NameOrder;
  /** Opens the "Par catégorie" view on this division (division page opened without a team). */
  initialDivisionId?: string;
  /** Team already followed in another division. */
  savedTeam?: ResolvedTeam;
  savedTeamDivisionName?: string;
  savedTeamHref?: string;
  /** Standings page of the current division, to browse without following a team. */
  browseHref: string;
  onSelect: (teamId: string) => void;
}

/** First visit (or division without the followed team): guides the visitor to pick a team. */
export function TeamChooser({
  regionName,
  groups,
  schools,
  nameOrder,
  initialDivisionId,
  savedTeam,
  savedTeamDivisionName,
  savedTeamHref,
  browseHref,
  onSelect,
}: TeamChooserProps) {
  const ui = useI18n();
  const initialDivision = groups.some((g) => g.division.id === initialDivisionId)
    ? initialDivisionId
    : undefined;
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<Mode>('divisions');
  const [schoolId, setSchoolId] = useState<string>();
  const [divisionId, setDivisionId] = useState<string | undefined>(initialDivision);
  const cardRef = useRef<HTMLElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  const schoolMap = useMemo(() => new Map(schools.map((s) => [s.id, s])), [schools]);

  const entries = useMemo<Entry[]>(
    () =>
      groups.flatMap(({ division, teams }, divisionIndex) =>
        teams.map((team) => {
          const school = team.schoolId ? schoolMap.get(team.schoolId) : undefined;
          const haystack = fold(
            [
              team.displayName,
              team.secondaryName,
              team.name,
              team.nickname,
              school?.name,
              school?.shortName,
              school?.nickname,
              school?.city,
              ...(school?.aliases ?? []),
              ...team.aliases,
              division.name,
              ui.division(division.name),
            ]
              .filter(Boolean)
              .join(' ')
          );
          return { team, division, divisionIndex, school, names: chooserNames(team, school, nameOrder), haystack };
        })
      ),
    [groups, schoolMap, nameOrder, ui]
  );

  const schoolsWithTeams = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of entries) if (e.school) counts.set(e.school.id, (counts.get(e.school.id) ?? 0) + 1);
    return schools
      .filter((s) => counts.has(s.id))
      .map((s) => ({ school: s, count: counts.get(s.id)! }))
      .sort((a, b) => a.school.name.localeCompare(b.school.name, ui.locale));
  }, [entries, schools, ui.locale]);

  const levels = useMemo(() => {
    const byLevel = new Map<string, TeamGroup[]>();
    for (const g of groups) byLevel.set(g.division.level, [...(byLevel.get(g.division.level) ?? []), g]);
    return [...byLevel.entries()];
  }, [groups]);

  const searchKey = fold(query).trim();
  const searching = searchKey.length > 0;
  const results = useMemo(() => {
    const tokens = searchKey.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return [];
    const sortName = (e: Entry) => e.school?.name ?? e.team.displayName;
    return entries
      .filter((e) => tokens.every((t) => e.haystack.includes(t)))
      .sort((a, b) => sortName(a).localeCompare(sortName(b), ui.locale) || a.divisionIndex - b.divisionIndex);
  }, [entries, searchKey, ui.locale]);

  const openDetail = (apply: () => void) => {
    apply();
    requestAnimationFrame(() => {
      if ((cardRef.current?.getBoundingClientRect().top ?? 0) < 0) {
        cardRef.current?.scrollIntoView({ block: 'start' });
      }
      backRef.current?.focus({ preventScroll: true });
    });
  };

  const selectedSchool = schoolId ? schoolMap.get(schoolId) : undefined;
  const selectedGroup = groups.find((g) => g.division.id === divisionId);

  let body: ReactNode;
  if (searching) {
    body =
      results.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
          {ui.noMatches(query.trim())}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {results.slice(0, MAX_RESULTS).map(({ team, division, names }) => (
            <TeamRow
              key={team.id}
              team={team}
              primary={names.primary}
              secondary={[names.secondary, ui.division(division.name)].filter(Boolean).join(' · ')}
              onSelect={onSelect}
            />
          ))}
        </ul>
      );
  } else if (mode === 'schools' && selectedSchool) {
    const schoolEntries = entries.filter((e) => e.school?.id === selectedSchool.id);
    body = (
      <Detail
        backRef={backRef}
        backLabel={ui.allSchools}
        onBack={() => setSchoolId(undefined)}
        title={selectedSchool.name}
        subtitle={`${selectedSchool.city} · ${ui.teamCount(schoolEntries.length)}`}
      >
        {schoolEntries.map(({ team, division, names }) => (
          <TeamRow
            key={team.id}
            team={team}
            primary={ui.division(division.name)}
            secondary={names.inSchool}
            onSelect={onSelect}
          />
        ))}
      </Detail>
    );
  } else if (mode === 'schools') {
    body = (
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {schoolsWithTeams.map(({ school, count }) => (
          <li key={school.id}>
            <button
              type="button"
              onClick={() => openDetail(() => setSchoolId(school.id))}
              className="flex h-full w-full items-center gap-3 rounded-2xl border border-slate-200/80 bg-surface px-3 py-2.5 text-left transition hover:border-sky-300 hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
            >
              <TeamBadge
                name={school.shortName || school.name}
                primaryColor={school.primaryColor}
                secondaryColor={school.secondaryColor}
                size="sm"
              />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="line-clamp-2 text-sm font-bold text-slate-900">{school.name}</span>
                <span className="block truncate text-xs text-slate-500">
                  {school.city} · {ui.teamCount(count)}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
          </li>
        ))}
      </ul>
    );
  } else if (selectedGroup) {
    body = (
      <Detail
        backRef={backRef}
        backLabel={ui.allCategories}
        onBack={() => setDivisionId(undefined)}
        title={ui.division(selectedGroup.division.name)}
        subtitle={ui.teamCount(selectedGroup.teams.length)}
      >
        {entries
          .filter((e) => e.division.id === selectedGroup.division.id)
          .sort((a, b) => a.names.primary.localeCompare(b.names.primary, ui.locale))
          .map(({ team, names }) => (
            <TeamRow
              key={team.id}
              team={team}
              primary={names.primary}
              secondary={names.secondary}
              onSelect={onSelect}
            />
          ))}
      </Detail>
    );
  } else {
    body = (
      <div className="space-y-4">
        {levels.map(([level, levelGroups]) => (
          <div key={level}>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{level}</h4>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {levelGroups.map(({ division, teams }) => (
                <li key={division.id}>
                  <button
                    type="button"
                    onClick={() => openDetail(() => setDivisionId(division.id))}
                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-200/80 bg-surface px-3 py-2.5 text-left transition hover:border-sky-300 hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                  >
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-sm font-bold text-slate-900">{ui.division(division.name)}</span>
                      <span className="block truncate text-xs text-slate-500">{ui.teamCount(teams.length)}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {savedTeam ? (
        <div className="flex flex-wrap items-center gap-3 rounded-3xl border border-slate-200/80 bg-surface p-4 shadow-sm sm:p-5">
          <TeamBadge
            name={savedTeam.displayName}
            primaryColor={savedTeam.primaryColor}
            secondaryColor={savedTeam.secondaryColor}
          />
          <p className="min-w-0 flex-1 text-sm text-slate-600">
            {ui.following} <strong className="text-slate-900">{savedTeam.displayName}</strong>
            {savedTeamDivisionName && <> {ui.inDivision} {ui.division(savedTeamDivisionName)}</>}{ui.chooseAnother}
          </p>
          {savedTeamHref && (
            <a
              href={savedTeamHref}
              onClick={(e) => handleLinkClick(e, savedTeamHref)}
              className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white transition hover:opacity-90"
            >
              {ui.backToTeam}
              <ArrowRight className="h-4 w-4" />
            </a>
          )}
        </div>
      ) : (
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gold text-[#143e37] shadow-sm">
            <Volleyball className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">{ui.welcome}</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              {ui.introduction(regionName)}
            </p>
          </div>
        </div>
      )}

      <section
        ref={cardRef}
        aria-labelledby="team-chooser-title"
        className="scroll-mt-44 rounded-3xl border border-slate-200/80 bg-surface p-4 shadow-sm sm:p-6 short:scroll-mt-4"
      >
        <h3 id="team-chooser-title" className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
          <Star className="h-5 w-5 text-sky-600" />
          {ui.whichTeam}
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          {ui.searchHint}
        </p>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={ui.searchExample}
            aria-label={ui.search}
            autoComplete="off"
            enterKeyHint="search"
            className="w-full rounded-2xl border border-slate-300 bg-surface py-3 pl-10 pr-11 text-base text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-200 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={ui.clearSearch}
              className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {!searching && (
          <div role="group" aria-label={ui.browse} className="mt-4 inline-flex max-w-full rounded-2xl bg-slate-100 p-1">
            {(
              [
                ['schools', ui.bySchool, Building2],
                ['divisions', ui.byCategory, Layers],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                onClick={() => setMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                  mode === id ? 'bg-surface text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        )}

        <p aria-live="polite" className="sr-only">
          {searching && ui.found(results.length)}
        </p>

        <div className="mt-4">{body}</div>
      </section>

      <div className="space-y-1 text-center text-sm text-slate-500">
        <p>
          {ui.savedChoice}
        </p>
        {!savedTeam && (
          <p>
            {ui.noPreference}{' '}
            <a
              href={browseHref}
              onClick={(e) => handleLinkClick(e, browseHref)}
              className="font-semibold text-sky-700 hover:underline"
            >
              {ui.browseStandings}
            </a>
          </p>
        )}
      </div>
    </div>
  );
}

function Detail({
  backRef,
  backLabel,
  onBack,
  title,
  subtitle,
  children,
}: {
  backRef: RefObject<HTMLButtonElement | null>;
  backLabel: string;
  onBack: () => void;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div>
      <button
        ref={backRef}
        type="button"
        onClick={onBack}
        className="touch-target -ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-bold text-sky-700 hover:bg-sky-50"
      >
        <ChevronLeft className="h-4 w-4" />
        {backLabel}
      </button>
      <div className="mb-3 mt-2">
        <h4 className="text-base font-extrabold text-slate-900">{title}</h4>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">{children}</ul>
    </div>
  );
}

function TeamRow({
  team,
  primary,
  secondary,
  onSelect,
}: {
  team: ResolvedTeam;
  primary: string;
  secondary?: string;
  onSelect: (teamId: string) => void;
}) {
  const ui = useI18n();
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(team.id)}
        className="flex h-full w-full items-center gap-3 rounded-2xl border border-slate-200/80 bg-surface px-3 py-2.5 text-left transition hover:border-sky-300 hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
      >
        <TeamBadge
          name={team.displayName}
          primaryColor={team.primaryColor}
          secondaryColor={team.secondaryColor}
          size="sm"
        />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-sm font-bold text-slate-900">{primary}</span>
          {secondary && <span className="block truncate text-xs text-slate-500">{secondary}</span>}
        </span>
        <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">
          {ui.follow}
        </span>
      </button>
    </li>
  );
}

/** Shown once right after choosing a team on the welcome screen. */
export function FollowConfirmation({ team, onClose }: { team: ResolvedTeam; onClose: () => void }) {
  const ui = useI18n();
  return (
    <div
      role="status"
      className="mb-6 flex items-start gap-3 rounded-3xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
    >
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
      <p className="min-w-0 flex-1">
        <strong>{ui.nowFollowing} {team.displayName}.</strong> {ui.savedChoice}
      </p>
      <button
        type="button"
        onClick={onClose}
        aria-label={ui.close}
        className="-m-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-emerald-700 hover:bg-emerald-100"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Division pages without the followed team: invites to choose a team or to go back to it. */
export function FollowPrompt({
  savedTeam,
  savedTeamHref,
  chooseHref,
  onClose,
}: {
  savedTeam?: ResolvedTeam;
  savedTeamHref?: string;
  chooseHref: string;
  onClose: () => void;
}) {
  const ui = useI18n();
  const href = savedTeam && savedTeamHref ? savedTeamHref : chooseHref;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
      <Star className="h-5 w-5 shrink-0 text-sky-600" />
      <p className="min-w-0 flex-1 basis-48">
        {savedTeam ? (
          <>
            {ui.yourTeam} <strong>{savedTeam.displayName}</strong>{ui.differentCategory}
          </>
        ) : (
          <>
            <strong>{ui.followYourTeam}</strong> {ui.highlightTeam}
          </>
        )}
      </p>
      <div className="flex items-center gap-2">
        <a
          href={href}
          onClick={(e) => handleLinkClick(e, href)}
          className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 font-bold text-white transition hover:opacity-90"
        >
          {savedTeam ? ui.backToTeam : ui.chooseMyTeam}
          <ArrowRight className="h-4 w-4" />
        </a>
        <button
          type="button"
          onClick={onClose}
          aria-label={ui.hide}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sky-700 hover:bg-sky-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
