import { useAdminI18n } from '../adminMessages.js';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  Database,
  FileText,
  GitMerge,
  History,
  KeyRound,
  LoaderCircle,
  Lock,
  LogOut,
  Plus,
  Save,
  Search,
  Settings,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AppDataBundle,
  ParsedPdfPayload,
  ResolvedTeam,
  School,
  Team,
} from '../../shared/types.js';
import { linkTeamToSchool, normalizeKey, normalizeTeamSuffix, resolveTeam } from '../../shared/normalize.js';
import {
  adminLogin,
  adminLogout,
  adminVerify,
  commitImport,
  mergeTeamsApi,
  parsePdfFile,
  saveSchoolApi,
  saveTeamApi,
  updateConfigApi,
} from '../api.js';
import { AdminEditor } from './AdminEditor.js';
import { TeamBadge } from './TeamBadge.js';
import {
  buildAdminHref,
  handleLinkClick,
  navigate,
  type AdminTab,
} from '../router.js';
import { DataManagementPanel } from './DataManagementPanel.js';
import { RseqImportPanel } from './RseqImportPanel.js';
import { ScheduleReview } from './ScheduleReview.js';

interface AdminViewProps {
  data: AppDataBundle;
  /** Active tab, from the URL (/admin/{slug}). */
  tab: AdminTab;
  onDataChange: (next: AppDataBundle) => void;
  onRefresh: () => Promise<void>;
}

const setTab = (next: AdminTab) => navigate(buildAdminHref(next));

const filterSelectClass = 'w-full min-w-0 truncate rounded-xl border border-slate-300 bg-surface px-3.5 py-2 text-sm font-semibold text-slate-800 sm:w-64';

interface FilterBarProps {
  searchId: string;
  label: string;
  query: string;
  onQueryChange: (value: string) => void;
  count: string;
  canReset: boolean;
  onReset: () => void;
  children: ReactNode;
  action?: ReactNode;
}

function FilterBar({ searchId, label, query, onQueryChange, count, canReset, onReset, children, action }: FilterBarProps) {
  const ui = useAdminI18n();
  const search = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-surface px-4 py-3 shadow-sm lg:flex-nowrap">
      <div className="relative w-full sm:w-64">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          ref={search}
          id={searchId}
          type="search"
          enterKeyHint="search"
          aria-label={label}
          placeholder={label}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-surface py-2 pr-3 pl-9 text-sm"
        />
      </div>
      {children}
      <span role="status" className="shrink-0 text-xs font-semibold tabular-nums text-slate-600">
        {count}
      </span>
      {canReset && (
        <button
          type="button"
          title={ui.resetFilters}
          onClick={() => {
            onReset();
            search.current?.focus();
          }}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg p-2 text-xs font-bold text-sky-700 hover:bg-sky-50"
        >
          <X className="h-4 w-4" />
          <span className="lg:max-xl:sr-only">{ui.resetFilters}</span>
        </button>
      )}
      {action}
    </div>
  );
}

export function AdminView({ data, tab, onDataChange, onRefresh }: AdminViewProps) {
  const ui = useAdminI18n();
  const [authed, setAuthed] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loggingIn, setLoggingIn] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState<Error | null>(null);

  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // PDF Import state
  const [pdfTypeHint, setPdfTypeHint] = useState<'' | 'calendar' | 'standings' | 'results' | 'schedule'>('');
  const [parsing, setParsing] = useState(false);
  const [savingImport, setSavingImport] = useState(false);
  const [draft, setDraft] = useState<ParsedPdfPayload | null>(null);

  // Teams management state
  const [teamDivFilter, setTeamDivFilter] = useState('');
  const [teamSchoolFilter, setTeamSchoolFilter] = useState('');
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [teamSearch, setTeamSearch] = useState('');
  const [mergeSourceId, setMergeSourceId] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [merging, setMerging] = useState(false);

  // Schools management state
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolLevelFilter, setSchoolLevelFilter] = useState('');
  const [editingSchool, setEditingSchool] = useState<Partial<School> | null>(null);

  // Settings state
  const [regionName, setRegionName] = useState(data.config.regionName);
  const [newPin, setNewPin] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [configError, setConfigError] = useState('');

  useEffect(() => {
    adminVerify()
      .then((ok) => setAuthed(ok))
      .catch((err) => setLoginError(err instanceof Error ? err : new Error(String(err))))
      .finally(() => setCheckingAuth(false));
  }, []);

  // Switching or restoring a season replaces the divisions: keep the team filter valid
  useEffect(() => {
    if (!teamDivFilter || data.divisions.some((d) => d.id === teamDivFilter)) return;
    setTeamDivFilter('');
  }, [data.divisions, teamDivFilter]);

  useEffect(() => {
    setMergeSourceId('');
    setMergeTargetId('');
  }, [teamDivFilter]);

  useEffect(() => {
    if (toast?.kind !== 'success') return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = (kind: 'success' | 'error', text: string) => setToast({ kind, text });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      await adminLogin(pinInput);
      setAuthed(true);
      setPinInput('');
    } catch (err) {
      setLoginError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await adminLogout();
    setToast(null);
    setAuthed(false);
  };

  const showDraft = () =>
    window.setTimeout(
      () => document.getElementById('import-draft')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      50
    );

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setParsing(true);
    setDraft(null);
    try {
      const parsed = await parsePdfFile(file, pdfTypeHint);
      setDraft(parsed);
      showDraft();
      notify('success', `${ui.tr('PDF analysé', 'PDF processed', 'PDF analizado')} (${ui.pdfTypes[parsed.type]}). ${ui.reviewFirst}`);
    } catch (err) {
      notify('error', ui.errorText(err, ui.parseError));
    } finally {
      setParsing(false);
    }
  };

  const handleCommitDraft = async () => {
    if (!draft) return;
    setSavingImport(true);
    try {
      const res = await commitImport(draft);
      onDataChange(res.data);
      setDraft(null);
      notify('success', res.summary);
    } catch (err) {
      notify('error', ui.errorText(err, ui.saveError));
    } finally {
      setSavingImport(false);
    }
  };

  const handleSaveTeam = async () => {
    if (!editingTeam) return;
    const payload: Partial<Team> = {
      id: editingTeam.id,
      divisionId: editingTeam.divisionId,
      schoolId: editingTeam.schoolId || undefined,
      name: editingTeam.schoolId ? undefined : editingTeam.name?.trim(),
      suffix: editingTeam.schoolId ? normalizeTeamSuffix(editingTeam.suffix) : undefined,
      primaryColor: editingTeam.primaryColor?.trim() || undefined,
      secondaryColor: editingTeam.secondaryColor?.trim() || undefined,
      aliases: editingTeam.aliases,
    };
    const { team } = await saveTeamApi(payload);
    await onRefresh();
    const sc = data.schools.find((s) => s.id === team.schoolId);
    const { displayName } = resolveTeam(team, sc);
    setEditingTeam(null);
    notify('success', ui.tr(`Équipe « ${displayName} » enregistrée.`, `Team “${displayName}” saved.`, `Equipo «${displayName}» guardado.`));
  };

  const handleMergeTeams = async () => {
    if (!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId) return;
    setMerging(true);
    try {
      const res = await mergeTeamsApi(mergeSourceId, mergeTargetId);
      onDataChange(res.data);
      setMergeSourceId('');
      setMergeTargetId('');
      const targetSchool = res.data.schools.find((s) => s.id === res.team.schoolId);
      const resolvedTarget = resolveTeam(res.team, targetSchool);
      const name = resolvedTarget.name;
      notify('success', ui.tr(`Équipes fusionnées dans « ${name} ».`, `Teams merged into “${name}”.`, `Equipos fusionados en «${name}».`));
    } catch (err) {
      notify('error', ui.errorText(err, ui.mergeError));
    } finally {
      setMerging(false);
    }
  };

  const handleSaveSchool = async () => {
    if (!editingSchool?.name?.trim()) throw new Error(ui.schoolNameRequired);
    await saveSchoolApi(editingSchool);
    await onRefresh();
    setEditingSchool(null);
    const name = editingSchool.name;
    notify('success', ui.tr(`École « ${name} » enregistrée.`, `School “${name}” saved.`, `Escuela «${name}» guardada.`));
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigError('');
    setSavingConfig(true);
    try {
      await updateConfigApi({
        regionName,
        newPin: newPin.trim() || undefined,
      });
      await onRefresh();
      setNewPin('');
      notify('success', ui.settingsSaved);
    } catch (err) {
      setConfigError(ui.errorText(err, ui.saveError));
    } finally {
      setSavingConfig(false);
    }
  };

  if (checkingAuth) {
    return (
      <div role="status" className="flex items-center justify-center gap-2 rounded-3xl border border-slate-200 bg-surface p-12 text-sm text-slate-600">
        <LoaderCircle className="h-4 w-4 animate-spin" />
        {ui.checkingSession}
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="admin-panel mx-auto max-w-md rounded-3xl border border-slate-200/80 bg-surface p-8 shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ink text-white">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-center text-xl font-extrabold text-slate-900">
          {ui.adminArea}
        </h2>
        <p className="mt-1 text-center text-sm text-slate-500">
          {ui.pinHint}
        </p>

        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-pin" className="block text-xs font-bold uppercase tracking-wide text-slate-600">
              {ui.pin}
            </label>
            <input
              id="admin-pin"
              aria-describedby={loginError ? 'admin-login-error' : undefined}
              autoComplete="current-password"
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="••••"
              autoFocus
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center text-lg tracking-[0.35em] font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
            />
          </div>
          {loginError && (
            <p id="admin-login-error" role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-700">
              {ui.errorText(loginError, ui.invalidPin)}
            </p>
          )}
          <button
            type="submit"
            disabled={loggingIn}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink py-2.5 text-sm font-bold text-white transition hover:bg-ink-hover disabled:opacity-60"
          >
            {loggingIn && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {ui.unlock}
          </button>
          <p className="text-center text-xs text-slate-600">
            {ui.defaultPin} <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">1234</code> {ui.pinSettings}
          </p>
        </form>
      </div>
    );
  }

  const schoolMap = new Map(data.schools.map((s) => [s.id, s]));
  const rawTeamMap = new Map(data.teams.map((t) => [t.id, t]));
  const resolvedTeams: ResolvedTeam[] = data.teams.map((t) =>
    resolveTeam(t, t.schoolId ? schoolMap.get(t.schoolId) : undefined)
  );
  const divisionMap = new Map(data.divisions.map((d, index) => [d.id, { ...d, index }]));
  const divisionIndex = (id: string) => divisionMap.get(id)?.index ?? data.divisions.length;
  const scopedTeams = resolvedTeams.filter((t) => !teamDivFilter || t.divisionId === teamDivFilter);
  const mergeCandidates = teamDivFilter
    ? [...scopedTeams].sort((a, b) => a.name.localeCompare(b.name, ui.locale))
    : [];
  const selectedSchool = schoolMap.get(teamSchoolFilter);
  const teamQuery = normalizeKey(teamSearch);
  const visibleTeams = scopedTeams
    .filter((team) => {
      if (selectedSchool && team.schoolId !== selectedSchool.id) return false;
      if (!teamQuery) return true;
      const school = team.schoolId ? schoolMap.get(team.schoolId) : undefined;
      return [team.displayName, team.name, team.nickname, school?.name, school?.city, ...team.aliases]
        .some((name) => name && normalizeKey(name).includes(teamQuery));
    })
    .sort((a, b) =>
      a.displayName.localeCompare(b.displayName, ui.locale) || divisionIndex(a.divisionId) - divisionIndex(b.divisionId)
    );
  const uniqueLevels = Array.from(new Set(data.divisions.map((d) => d.level)));

  const openEditTeam = (teamId: string) => {
    const raw = rawTeamMap.get(teamId);
    if (raw) setEditingTeam({ ...raw });
  };

  const teamMatchesSchoolFilter = (t: ResolvedTeam) => {
    if (!schoolLevelFilter) return true;
    if (schoolLevelFilter.startsWith('level:')) {
      const lvl = schoolLevelFilter.slice('level:'.length);
      return divisionMap.get(t.divisionId)?.level === lvl;
    }
    if (schoolLevelFilter.startsWith('div:')) {
      return t.divisionId === schoolLevelFilter.slice('div:'.length);
    }
    return true;
  };

  const filteredSchools = data.schools.filter((s) => {
    const schoolTeams = resolvedTeams.filter((t) => t.schoolId === s.id);
    if (schoolLevelFilter && !schoolTeams.some(teamMatchesSchoolFilter)) {
      return false;
    }
    const q = schoolSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.shortName?.toLowerCase().includes(q) ?? false) ||
      s.city.toLowerCase().includes(q) ||
      (s.nickname?.toLowerCase().includes(q) ?? false) ||
      s.aliases.some((a) => a.toLowerCase().includes(q)) ||
      schoolTeams.some((t) => t.displayName.toLowerCase().includes(q) || t.name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="admin-panel space-y-4">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-surface p-3 shadow-sm">
        <nav aria-label={ui.adminArea} className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'import', icon: Upload },
              { id: 'teams', icon: Users, count: data.teams.length },
              { id: 'schools', icon: Building2, count: data.schools.length },
              { id: 'data', icon: Database },
              { id: 'settings', icon: Settings },
            ] as { id: AdminTab; icon: typeof Upload; count?: number }[]
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            const href = buildAdminHref(item.id);
            return (
              <a
                key={item.id}
                href={href}
                onClick={(e) => handleLinkClick(e, href)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition ${
                  active
                    ? 'bg-ink text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                {ui.adminTabs[item.id]}
                {item.count !== undefined && ` (${item.count})`}
              </a>
            );
          })}
        </nav>

        <button
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 sm:self-center"
        >
          <LogOut className="h-3.5 w-3.5" />
          {ui.lock}
        </button>
      </div>

      {toast && (
        <div
          className={`fixed right-4 bottom-4 z-50 flex max-h-[40vh] w-[min(28rem,calc(100%-2rem))] items-start justify-between gap-3 overflow-auto rounded-2xl border p-3 text-sm font-semibold shadow-lg ${
            toast.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span role={toast.kind === 'success' ? 'status' : 'alert'} className="flex min-w-0 items-center gap-2 [overflow-wrap:anywhere]">
            {toast.kind === 'success' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <AlertTriangle className="h-4 w-4" />
            )}
            {toast.text}
          </span>
          <button aria-label={ui.close} className="touch-target rounded-lg p-1 hover:bg-surface" onClick={() => setToast(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1: PDF IMPORT & REVIEW */}
      {tab === 'import' && (
        <div className="space-y-4">
          <RseqImportPanel
            data={data}
            onDataChange={onDataChange}
            notify={notify}
            onReview={(payload) => {
              setDraft(payload);
              const name = payload.fileName;
              notify('success', `${ui.tr(`Fichier « ${name} » analysé.`, `File “${name}” processed.`, `Archivo «${name}» analizado.`)} ${ui.reviewFirst}`);
              showDraft();
            }}
          />

          {/* Interactive Review & Edit Screen */}
          {draft && (
            <div id="import-draft" className="scroll-mt-48 space-y-4 rounded-3xl border-2 border-sky-300 bg-surface p-5 shadow-md lg:scroll-mt-32">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-extrabold uppercase text-sky-800">
                      {ui.pdfTypes[draft.type]}
                    </span>
                    <span className="break-all text-xs font-medium text-slate-600">{draft.fileName}</span>
                  </div>
                  <h4 className="mt-1 text-lg font-extrabold text-slate-900">
                    {ui.reviewLocal}
                  </h4>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    onClick={() => setDraft(null)}
                    disabled={savingImport}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {ui.cancel}
                  </button>
                  <button
                    onClick={handleCommitDraft}
                    disabled={savingImport}
                    className="inline-flex items-center gap-2 rounded-xl bg-ink px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-ink-hover disabled:opacity-50"
                  >
                    {savingImport ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    {savingImport ? ui.saving : ui.confirmSave}
                  </button>
                </div>
              </div>

              {draft.warnings.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <div className="font-bold">{ui.warnings}</div>
                  <ul className="mt-1 list-disc pl-4">
                    {draft.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* REVIEW: STANDINGS */}
              {draft.type === 'standings' && (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="standings-category" className="text-xs font-bold text-slate-600">{ui.category}</label>
                      <input
                        id="standings-category"
                        value={draft.standings.divisionName}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            standings: { ...draft.standings, divisionName: e.target.value },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="standings-label" className="text-xs font-bold text-slate-600">{ui.label}</label>
                      <input
                        id="standings-label"
                        value={draft.standings.label}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            standings: { ...draft.standings, label: e.target.value },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="standings-number" className="text-xs font-bold text-slate-600">{ui.tournamentNumber}</label>
                      <input
                        id="standings-number"
                        inputMode="numeric"
                        type="number"
                        value={draft.standings.tournamentNumber}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            standings: {
                              ...draft.standings,
                              tournamentNumber: Number(e.target.value) || 1,
                            },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="scrollbar-table overflow-x-auto rounded-2xl border border-slate-200">
                    <table aria-label={ui.overall} className="w-full min-w-[700px] text-xs">
                      <thead className="bg-slate-50 font-bold text-slate-600">
                        <tr>
                          <th className="p-2 text-center">{ui.rank}</th>
                          <th className="p-2 text-left">{ui.team}</th>
                          <th className="p-2 text-center">{ui.gamesAbbr}</th>
                          <th className="p-2 text-center">{ui.wonAbbr}</th>
                          <th className="p-2 text-center">{ui.lostAbbr}</th>
                          <th className="p-2 text-center">{ui.forAbbr}</th>
                          <th className="p-2 text-center">{ui.againstAbbr}</th>
                          <th className="p-2 text-center">{ui.ethicsAbbr}</th>
                          <th className="p-2 text-center">{ui.pts}</th>
                          <th className="p-2 text-center">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {draft.standings.rows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="p-1.5 text-center">
                              <input
                                aria-label={`${ui.rank} — ${row.teamName}`}
                                inputMode="numeric"
                                type="number"
                                value={row.rank}
                                onChange={(e) => {
                                  const rows = [...draft.standings.rows];
                                  rows[idx] = { ...row, rank: Number(e.target.value) };
                                  setDraft({ ...draft, standings: { ...draft.standings, rows } });
                                }}
                                className="w-12 rounded border border-slate-200 p-1 text-center font-bold"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                aria-label={`${ui.team} #${idx + 1}`}
                                value={row.teamName}
                                onChange={(e) => {
                                  const rows = [...draft.standings.rows];
                                  rows[idx] = { ...row, teamName: e.target.value };
                                  setDraft({ ...draft, standings: { ...draft.standings, rows } });
                                }}
                                className="w-full rounded border border-slate-200 px-2 py-1 font-semibold"
                              />
                            </td>
                            {(
                              [
                                'gamesPlayed',
                                'setsWon',
                                'setsLost',
                                'pointsFor',
                                'pointsAgainst',
                                'ethics',
                                'rankingPoints',
                                'totalPoints',
                              ] as const
                            ).map((field) => (
                              <td key={field} className="p-1.5 text-center">
                                <input
                                  aria-label={`${field === 'totalPoints' ? 'Total' : ui[field]} — ${row.teamName}`}
                                  inputMode="numeric"
                                  type="number"
                                  value={row[field]}
                                  onChange={(e) => {
                                    const rows = [...draft.standings.rows];
                                    rows[idx] = { ...row, [field]: Number(e.target.value) };
                                    setDraft({ ...draft, standings: { ...draft.standings, rows } });
                                  }}
                                  className="w-14 rounded border border-slate-200 p-1 text-center tabular-nums"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* REVIEW: RESULTS */}
              {draft.type === 'results' && (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div>
                      <label htmlFor="results-category" className="text-xs font-bold text-slate-600">{ui.category}</label>
                      <input
                        id="results-category"
                        value={draft.tournament.divisionName}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            tournament: { ...draft.tournament, divisionName: e.target.value },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="results-label" className="text-xs font-bold text-slate-600">{ui.dateText}</label>
                      <input
                        id="results-label"
                        value={draft.tournament.dateLabel}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            tournament: { ...draft.tournament, dateLabel: e.target.value },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="results-date" className="text-xs font-bold text-slate-600">{ui.isoDate}</label>
                      <input
                        id="results-date"
                        type="date"
                        value={draft.tournament.date}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            tournament: { ...draft.tournament, date: e.target.value },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="results-venue" className="text-xs font-bold text-slate-600">{ui.venue}</label>
                      <input
                        id="results-venue"
                        value={draft.tournament.venueName}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            tournament: {
                              ...draft.tournament,
                              venueName: e.target.value,
                              sections: draft.tournament.sections.map((s) =>
                                s.venueName === draft.tournament.venueName ? { ...s, venueName: e.target.value } : s
                              ),
                            },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  {draft.tournament.sections.map((sec, sIdx) => (
                    <div
                      key={sec.sectionName}
                      className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                    >
                      <div className="font-extrabold text-slate-900">
                        {ui.section} {sec.sectionName} ({ui.teamCount(sec.teams.length)}, {ui.matchCount(sec.matches.length)}, {ui.finalCount(sec.finals.length)})
                        {sec.venueName && sec.venueName !== draft.tournament.venueName && (
                          <span className="font-semibold text-amber-700"> — {sec.venueName}</span>
                        )}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {sec.teams.map((st, tIdx) => (
                          <div
                            key={st.slot}
                            className="flex items-center gap-2 rounded-xl bg-surface p-2 border border-slate-200 text-xs"
                          >
                            <span className="font-bold text-slate-600">#{st.slot}</span>
                            <input
                              aria-label={`${ui.section} ${sec.sectionName} — ${ui.team} #${st.slot}`}
                              value={st.teamName}
                              onChange={(e) => {
                                const sections = [...draft.tournament.sections];
                                const nextTeams = [...sec.teams];
                                const oldName = st.teamName;
                                const newName = e.target.value;
                                nextTeams[tIdx] = { ...st, teamName: newName };
                                const nextMatches = sec.matches.map((m) => ({
                                  ...m,
                                  teamAName: m.teamASlot === st.slot ? newName : m.teamAName,
                                  teamBName: m.teamBSlot === st.slot ? newName : m.teamBName,
                                }));
                                const nextFinals = sec.finals.map((f) => ({
                                  ...f,
                                  teamAName: f.teamAName === oldName ? newName : f.teamAName,
                                  teamBName: f.teamBName === oldName ? newName : f.teamBName,
                                }));
                                sections[sIdx] = {
                                  ...sec,
                                  teams: nextTeams,
                                  matches: nextMatches,
                                  finals: nextFinals,
                                };
                                setDraft({
                                  ...draft,
                                  tournament: { ...draft.tournament, sections },
                                });
                              }}
                              className="min-w-0 flex-1 rounded border border-slate-200 px-2 py-1 font-semibold"
                            />
                            <span className="tabular-nums text-slate-500">
                              {st.setsWon}-{st.setsLost} ({ui.ordinal(st.rank)})
                            </span>
                          </div>
                        ))}
                      </div>
                      {sec.finals.length > 0 && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {sec.finals.map((f) => (
                            <div
                              key={f.id}
                              className="rounded-xl bg-surface px-3 py-2 border border-amber-200 text-xs"
                            >
                              <div className="font-bold text-amber-800">{ui.finalLabel(f.label)}</div>
                              <div className="mt-0.5 text-slate-700">
                                {f.teamAName} vs {f.teamBName} :{' '}
                                <span className="font-mono font-bold">
                                  {f.sets.map((s) => `${s.a}-${s.b}`).join(', ')}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* REVIEW: CALENDAR */}
              {draft.type === 'calendar' && (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {draft.divisions.map((item, idx) => (
                    <div
                      key={item.division.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm"
                    >
                      <div>
                        <span className="font-bold text-slate-900">{ui.division(item.division.name)}</span>
                        <span className="ml-2 text-xs text-slate-500">
                          {ui.teamCount(item.teamNames.length)} · {ui.tournamentCount(item.division.schedule.length)}
                          {' · '}{ui.poolCount(Object.keys(item.division.initialSections).length)}
                        </span>
                      </div>
                      <button
                        onClick={() => {
                          setDraft({
                            ...draft,
                            divisions: draft.divisions.filter((_, i) => i !== idx),
                          });
                        }}
                        className="py-1 text-xs font-semibold text-rose-700 hover:underline"
                      >
                        {ui.exclude}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* REVIEW: SCHEDULE (read-only: teams are linked to existing ones when saved) */}
              {draft.type === 'schedule' && (
                <ScheduleReview schedule={draft.schedule} data={data} />
              )}
            </div>
          )}

          <details className="group rounded-3xl border border-slate-200/80 bg-surface shadow-sm">
            <summary className="flex cursor-pointer items-center gap-2 rounded-3xl px-5 py-3 text-sm font-bold text-slate-700 hover:text-slate-900">
              <Upload className="h-4 w-4 text-slate-500" />
              {ui.importPdf}
              <ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" />
            </summary>
            <div className="px-5 pb-5">
              <p className="text-sm text-slate-600">{ui.importHint}</p>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                <select
                  aria-label={ui.pdfType}
                  value={pdfTypeHint}
                  onChange={(e) => setPdfTypeHint(e.target.value as typeof pdfTypeHint)}
                  className="rounded-xl border border-slate-300 bg-surface px-3.5 py-2 text-sm font-semibold text-slate-800"
                >
                  <option value="">{ui.detectType}</option>
                  <option value="calendar">{ui.masterSchedule}</option>
                  <option value="standings">{ui.overall}</option>
                  <option value="results">{ui.pdfTypes.results}</option>
                  <option value="schedule">{ui.pdfTypes.schedule}</option>
                </select>
                <label className="relative inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50">
                  {parsing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  <span aria-live="polite">{parsing ? ui.parsing : ui.selectPdf}</span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    disabled={parsing}
                    className="sr-only"
                    onChange={(e) => {
                      handleFileSelected(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
          </details>

          {/* Recent Import History */}
          <div className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" />
              <h3 className="text-base font-extrabold text-slate-900">
                {ui.importHistory} ({data.imports.length})
              </h3>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {data.imports.slice(0, 10).map((imp) => (
                <div
                  key={imp.id}
                  className="flex flex-col gap-2 py-2 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-2.5 [overflow-wrap:anywhere]">
                    <FileText className="h-4 w-4 text-sky-600 shrink-0" />
                    <div>
                      <span className="font-bold text-slate-900">{imp.fileName}</span>
                      <p className="text-xs text-slate-500">{imp.summary}</p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-slate-600">
                    {new Date(imp.importedAt).toLocaleString(ui.locale)}
                  </span>
                </div>
              ))}
              {data.imports.length === 0 && (
                <p className="py-4 text-sm text-slate-500">{ui.noImports}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TEAMS & MERGE */}
      {tab === 'teams' && (
        <div className="space-y-3">
          <FilterBar
            searchId="team-search"
            label={ui.filterTeams}
            query={teamSearch}
            onQueryChange={setTeamSearch}
            count={ui.teamCount(visibleTeams.length)}
            canReset={!merging && Boolean(teamSearch || teamDivFilter || selectedSchool)}
            onReset={() => {
              setTeamSearch('');
              setTeamDivFilter('');
              setTeamSchoolFilter('');
            }}
          >
            <select
              aria-label={ui.category}
              value={teamDivFilter}
              disabled={merging}
              onChange={(e) => setTeamDivFilter(e.target.value)}
              className={filterSelectClass}
            >
              <option value="">{ui.allCategories}</option>
              {data.divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {ui.division(d.name)}
                </option>
              ))}
            </select>
            <select
              aria-label={ui.bySchool}
              value={selectedSchool?.id ?? ''}
              title={selectedSchool?.name ?? ui.allSchools}
              onChange={(e) => setTeamSchoolFilter(e.target.value)}
              className={filterSelectClass}
            >
              <option value="">{ui.allSchools}</option>
              {data.schools.map((school) => (
                <option key={school.id} value={school.id}>{school.name}</option>
              ))}
            </select>
          </FilterBar>

          {/* Merge Duplicate/Renamed Teams Box */}
          <details hidden={!teamDivFilter} className="group rounded-xl border border-slate-200 bg-surface open:border-amber-200 open:bg-amber-50">
            <summary className="flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-slate-700 hover:text-slate-900 group-open:text-amber-900">
              <GitMerge className="h-4 w-4" />
              {ui.mergeTeams}
              <ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" />
            </summary>
            <p className="px-4 text-xs text-amber-900">
              {ui.mergeHint}
            </p>
            <div className="flex flex-col gap-2 px-4 pt-3 pb-4 sm:flex-row sm:items-center">
              <select
                aria-label={ui.mergeSource}
                disabled={merging}
                value={mergeSourceId}
                onChange={(e) => setMergeSourceId(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-amber-300 bg-surface px-3 py-2 text-xs font-semibold"
              >
                <option value="">{ui.mergeSource}</option>
                {mergeCandidates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <span className="text-center text-xs font-bold text-amber-700">{ui.mergeInto}</span>
              <select
                aria-label={ui.mergeTarget}
                disabled={merging}
                value={mergeTargetId}
                onChange={(e) => setMergeTargetId(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-amber-300 bg-surface px-3 py-2 text-xs font-semibold"
              >
                <option value="">{ui.mergeTarget}</option>
                {mergeCandidates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button
                onClick={handleMergeTeams}
                disabled={merging || !mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-800 px-4 py-2 text-xs font-bold text-white hover:bg-amber-900 disabled:opacity-50 dark:bg-ink dark:hover:bg-ink-hover"
              >
                {merging && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {ui.merge}
              </button>
            </div>
          </details>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {visibleTeams.length === 0 && (
              <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-surface p-6 text-center text-sm text-slate-600 [overflow-wrap:anywhere]">
                {selectedSchool ? ui.noTeamMatches : scopedTeams.length === 0 ? ui.noDivisionTeams : ui.noMatches(teamSearch)}
              </div>
            )}
            {visibleTeams.map((t) => {
              const sc = t.schoolId ? schoolMap.get(t.schoolId) : undefined;
              const division = divisionMap.get(t.divisionId);
              return (
                <div
                  key={t.id}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-surface px-3 py-2.5 shadow-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <TeamBadge
                      name={t.displayName}
                      primaryColor={t.primaryColor}
                      secondaryColor={t.secondaryColor}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="min-w-0 break-words text-sm font-bold text-slate-900">{t.displayName}</span>
                        {t.suffix || t.hasColorOverride ? (
                          <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 border border-sky-200">
                            {t.suffix && t.hasColorOverride
                              ? ui.suffixColours
                              : t.suffix
                                ? ui.suffix
                                : ui.customColours}
                          </span>
                        ) : (
                          sc && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {ui.inherited}
                            </span>
                          )
                        )}
                      </div>
                      <div className="break-words text-xs text-slate-600">
                        {sc?.name || ui.noLinkedSchool}
                        {!teamDivFilter && (
                          <span className="font-semibold"> · {division ? ui.division(division.name) : t.divisionId}</span>
                        )}
                      </div>
                      {t.aliases.length > 0 && (
                        <div title={t.aliases.join(', ')} className="truncate text-[11px] text-slate-500">
                          {ui.aliases} {t.aliases.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    aria-haspopup="dialog"
                    title={`${ui.editTeam} : ${t.displayName}`}
                    onClick={() => openEditTeam(t.id)}
                    className="shrink-0 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {ui.edit}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Edit Team Modal */}
          {editingTeam &&
            (() => {
              const linkedSchool = editingTeam.schoolId
                ? schoolMap.get(editingTeam.schoolId)
                : undefined;
              const {
                displayName,
                primaryColor: previewPrimary,
                secondaryColor: previewSecondary,
                hasColorOverride: hasCustomColors,
              } = resolveTeam(editingTeam, linkedSchool);
              const previewName = linkedSchool || editingTeam.name?.trim() ? displayName : ui.team;

              return (
                <AdminEditor title={ui.editTeam} onDismiss={() => setEditingTeam(null)} onSave={handleSaveTeam}>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <TeamBadge
                        name={previewName}
                        primaryColor={previewPrimary}
                        secondaryColor={previewSecondary}
                        size="md"
                      />
                      <p className="min-w-0 break-words text-sm font-semibold text-slate-700" aria-live="polite">
                        {ui.preview} {previewName}
                      </p>
                    </div>

                    <div>
                      <label htmlFor="team-school" className="text-xs font-bold text-slate-600">
                        {ui.linkedSchool}
                      </label>
                      <select
                        id="team-school"
                        value={editingTeam.schoolId || ''}
                        onChange={(e) => {
                          const school = schoolMap.get(e.target.value);
                          setEditingTeam(
                            school
                              ? linkTeamToSchool(editingTeam, school)
                              : { ...editingTeam, schoolId: undefined, suffix: undefined }
                          );
                        }}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      >
                        <option value="">{ui.noLinkedSchool}</option>
                        {data.schools.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.city})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <label htmlFor="team-name" className="text-xs font-bold text-slate-600">
                          {linkedSchool ? ui.optionalSuffix : ui.teamName}
                        </label>
                        {linkedSchool && editingTeam.suffix && (
                          <button
                            type="button"
                            onClick={() => setEditingTeam({ ...editingTeam, suffix: undefined })}
                            className="text-[11px] font-bold text-sky-700 hover:underline"
                          >
                            {ui.clearSuffix}
                          </button>
                        )}
                      </div>
                      <input
                        id="team-name"
                        aria-describedby="team-name-hint"
                        value={(linkedSchool ? editingTeam.suffix : editingTeam.name) ?? ''}
                        onChange={(e) =>
                          setEditingTeam({
                            ...editingTeam,
                            [linkedSchool ? 'suffix' : 'name']: e.target.value || undefined,
                          })
                        }
                        placeholder={linkedSchool ? ui.suffixExample : ui.teamName}
                        required={!linkedSchool}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                      <p id="team-name-hint" className="mt-1 text-xs text-slate-600">
                        {linkedSchool
                          ? ui.autoBrackets
                          : ui.linkOrName}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-700">{ui.colours}</div>
                          <div className="text-[11px] text-slate-500">
                            {hasCustomColors
                              ? ui.teamColours
                              : linkedSchool
                                ? `${ui.inheritFrom} ${linkedSchool.name}`
                                : ui.defaultColours}
                          </div>
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                          <input
                            type="checkbox"
                            checked={hasCustomColors}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setEditingTeam({
                                  ...editingTeam,
                                  primaryColor: linkedSchool?.primaryColor || '#1d4ed8',
                                  secondaryColor: linkedSchool?.secondaryColor || '#facc15',
                                });
                              } else {
                                setEditingTeam({
                                  ...editingTeam,
                                  primaryColor: undefined,
                                  secondaryColor: undefined,
                                });
                              }
                            }}
                            className="rounded border-slate-300"
                          />
                          {ui.customize}
                        </label>
                      </div>

                      {hasCustomColors ? (
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label htmlFor="team-primary" className="text-xs font-bold text-slate-600">
                              {ui.primary}
                            </label>
                            <div className="mt-1 flex items-center gap-2">
                              <input
                                id="team-primary"
                                type="color"
                                value={previewPrimary}
                                onChange={(e) =>
                                  setEditingTeam({
                                    ...editingTeam,
                                    primaryColor: e.target.value,
                                  })
                                }
                                className="h-9 w-12 cursor-pointer rounded border border-slate-300"
                              />
                              <input
                                aria-label={`${ui.primary} (HEX)`}
                                spellCheck={false}
                                autoCapitalize="off"
                                autoComplete="off"
                                value={editingTeam.primaryColor || ''}
                                onChange={(e) =>
                                  setEditingTeam({
                                    ...editingTeam,
                                    primaryColor: e.target.value,
                                  })
                                }
                                className="w-full rounded-xl border border-slate-300 bg-surface px-2.5 py-1.5 text-xs font-mono"
                              />
                            </div>
                          </div>
                          <div>
                            <label htmlFor="team-secondary" className="text-xs font-bold text-slate-600">
                              {ui.secondary}
                            </label>
                            <div className="mt-1 flex items-center gap-2">
                              <input
                                id="team-secondary"
                                type="color"
                                value={previewSecondary}
                                onChange={(e) =>
                                  setEditingTeam({
                                    ...editingTeam,
                                    secondaryColor: e.target.value,
                                  })
                                }
                                className="h-9 w-12 cursor-pointer rounded border border-slate-300"
                              />
                              <input
                                aria-label={`${ui.secondary} (HEX)`}
                                spellCheck={false}
                                autoCapitalize="off"
                                autoComplete="off"
                                value={editingTeam.secondaryColor || ''}
                                onChange={(e) =>
                                  setEditingTeam({
                                    ...editingTeam,
                                    secondaryColor: e.target.value,
                                  })
                                }
                                className="w-full rounded-xl border border-slate-300 bg-surface px-2.5 py-1.5 text-xs font-mono"
                              />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span
                            className="h-6 w-6 rounded-full border-2 border-surface shadow-xs ring-1 ring-slate-300"
                            style={{ backgroundColor: previewPrimary }}
                          />
                          <span
                            className="h-6 w-6 rounded-full border-2 border-surface shadow-xs ring-1 ring-slate-300"
                            style={{ backgroundColor: previewSecondary }}
                          />
                          <span className="text-xs font-mono text-slate-500">
                            {previewPrimary} / {previewSecondary}
                          </span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label htmlFor="team-aliases" className="text-xs font-bold text-slate-600">
                        {ui.pdfAliases}
                      </label>
                      <input
                        id="team-aliases"
                        value={editingTeam.aliases.join(', ')}
                        onChange={(e) =>
                          setEditingTeam({
                            ...editingTeam,
                            aliases: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </AdminEditor>
              );
            })()}
        </div>
      )}

      {/* TAB 3: SCHOOLS */}
      {tab === 'schools' && (
        <div className="space-y-3">
          <FilterBar
            searchId="school-search"
            label={ui.filter}
            query={schoolSearch}
            onQueryChange={setSchoolSearch}
            count={ui.schoolCount(filteredSchools.length)}
            canReset={Boolean(schoolSearch || schoolLevelFilter)}
            onReset={() => {
              setSchoolSearch('');
              setSchoolLevelFilter('');
            }}
            action={
              <button
                aria-haspopup="dialog"
                onClick={() =>
                  setEditingSchool({
                    name: '',
                    shortName: '',
                    nickname: '',
                    address: '',
                    city: '',
                    postalCode: '',
                    primaryColor: '#1d4ed8',
                    secondaryColor: '#facc15',
                    aliases: [],
                  })
                }
                className="ml-auto inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white hover:bg-ink-hover"
              >
                <Plus className="h-4 w-4" />
                {ui.addSchool}
              </button>
            }
          >
            <select
              aria-label={`${ui.level} / ${ui.category}`}
              value={schoolLevelFilter}
              onChange={(e) => setSchoolLevelFilter(e.target.value)}
              className={filterSelectClass}
            >
              <option value="">{ui.allLevels}</option>
              <optgroup label={ui.byLevel}>
                {uniqueLevels.map((lvl) => (
                  <option key={lvl} value={`level:${lvl}`}>
                    {lvl} {ui.allDivisions}
                  </option>
                ))}
              </optgroup>
              <optgroup label={ui.byDivision}>
                {data.divisions.map((d) => (
                  <option key={d.id} value={`div:${d.id}`}>
                    {ui.division(d.name)}
                  </option>
                ))}
              </optgroup>
            </select>
          </FilterBar>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredSchools.length === 0 && (
              <p className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-surface p-6 text-center text-sm text-slate-600">
                {data.schools.length ? ui.noSchoolMatches : ui.noSchoolsYet}
              </p>
            )}
            {filteredSchools.map((s) => {
              const associatedTeams = resolvedTeams
                .filter((t) => t.schoolId === s.id && teamMatchesSchoolFilter(t))
                .sort((a, b) => a.name.localeCompare(b.name, ui.locale));
              return (
                <div
                  key={s.id}
                  className="flex min-w-0 flex-col gap-2 rounded-2xl border border-slate-200 bg-surface p-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <TeamBadge
                        name={s.name}
                        primaryColor={s.primaryColor}
                        secondaryColor={s.secondaryColor}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="break-words text-sm font-bold text-slate-900">
                          {s.name}
                          {s.shortName && (
                            <span className="ml-1.5 text-xs font-semibold text-slate-500">« {s.shortName} »</span>
                          )}
                        </div>
                        <div className="break-words text-xs text-slate-600">
                          {[s.address, s.city].filter(Boolean).join(', ')} {s.postalCode}
                        </div>
                      </div>
                    </div>
                    <button
                      aria-haspopup="dialog"
                      title={`${ui.editSchool} : ${s.name}`}
                      onClick={() => setEditingSchool({ ...s })}
                      className="shrink-0 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      {ui.edit}
                    </button>
                  </div>

                  {associatedTeams.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
                      {associatedTeams.map((t) => {
                        const div = divisionMap.get(t.divisionId);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            aria-haspopup="dialog"
                            onClick={() => {
                              setTeamSchoolFilter('');
                              setTeamSearch('');
                              setTeamDivFilter(t.divisionId);
                              setTab('teams');
                              openEditTeam(t.id);
                            }}
                            title={`${ui.editTeam} ${t.name} (${div ? ui.division(div.name) : t.divisionId})`}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-900"
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: t.primaryColor }}
                            />
                            <span className="min-w-0 break-words">{t.displayName}</span>
                            {div && (
                              <span className="rounded border border-slate-200/70 bg-surface px-1 text-[10px] font-bold text-slate-600">
                                {ui.division(div.name)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="border-t border-slate-100 pt-2 text-xs italic text-slate-600">
                      {ui.noTeams}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {editingSchool && (
            <AdminEditor
              title={editingSchool.id ? ui.editSchool : ui.newSchool}
              onDismiss={() => setEditingSchool(null)}
              onSave={handleSaveSchool}
            >
              <div className="space-y-3">
                <div>
                  <label htmlFor="school-name" className="text-xs font-bold text-slate-600">{ui.fullName}</label>
                  <input
                    id="school-name"
                    value={editingSchool.name || ''}
                    onChange={(e) => setEditingSchool({ ...editingSchool, name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="school-short-name" className="text-xs font-bold text-slate-600">{ui.shortName}</label>
                  <input
                    id="school-short-name"
                    aria-describedby="school-short-hint"
                    value={editingSchool.shortName || ''}
                    onChange={(e) => setEditingSchool({ ...editingSchool, shortName: e.target.value })}
                    placeholder={ui.shortExample}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <p id="school-short-hint" className="mt-1 text-xs text-slate-600">
                    {ui.shortHint}
                  </p>
                </div>

                <div>
                  <label htmlFor="school-nickname" className="text-xs font-bold text-slate-600">
                    {ui.sportsName}
                  </label>
                  <input
                    id="school-nickname"
                    value={editingSchool.nickname || ''}
                    onChange={(e) =>
                      setEditingSchool({ ...editingSchool, nickname: e.target.value })
                    }
                    placeholder={ui.sportsExample}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <p className="rounded-xl bg-sky-50 px-3 py-2 text-[11px] text-sky-900">
                  {ui.coloursHint}{' '}
                  <strong>{ui.aliasesLabel}</strong> {ui.rseqAliases}
                </p>

                <div>
                  <label htmlFor="school-address" className="text-xs font-bold text-slate-600">{ui.street}</label>
                  <input
                    id="school-address"
                    autoComplete="off"
                    value={editingSchool.address || ''}
                    onChange={(e) =>
                      setEditingSchool({ ...editingSchool, address: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="school-city" className="text-xs font-bold text-slate-600">{ui.city}</label>
                    <input
                      id="school-city"
                      autoComplete="off"
                      value={editingSchool.city || ''}
                      onChange={(e) => setEditingSchool({ ...editingSchool, city: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="school-postal" className="text-xs font-bold text-slate-600">{ui.postalCode}</label>
                    <input
                      id="school-postal"
                      autoComplete="off"
                      autoCapitalize="characters"
                      value={editingSchool.postalCode || ''}
                      onChange={(e) =>
                        setEditingSchool({ ...editingSchool, postalCode: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="school-primary" className="text-xs font-bold text-slate-600">{ui.primary}</label>
                    <input
                      id="school-primary"
                      type="color"
                      value={editingSchool.primaryColor || '#1d4ed8'}
                      onChange={(e) =>
                        setEditingSchool({ ...editingSchool, primaryColor: e.target.value })
                      }
                      className="mt-1 h-9 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="school-secondary" className="text-xs font-bold text-slate-600">{ui.secondary}</label>
                    <input
                      id="school-secondary"
                      type="color"
                      value={editingSchool.secondaryColor || '#facc15'}
                      onChange={(e) =>
                        setEditingSchool({ ...editingSchool, secondaryColor: e.target.value })
                      }
                      className="mt-1 h-9 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="school-aliases" className="text-xs font-bold text-slate-600">
                    {ui.pdfAliases}
                  </label>
                  <input
                    id="school-aliases"
                    value={(editingSchool.aliases || []).join(', ')}
                    onChange={(e) =>
                      setEditingSchool({
                        ...editingSchool,
                        aliases: e.target.value
                          .split(',')
                          .map((x) => x.trim())
                          .filter(Boolean),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </AdminEditor>
          )}
        </div>
      )}

      {/* TAB 4: SEASONS & VERSION HISTORY */}
      {tab === 'data' && (
        <DataManagementPanel data={data} onDataChange={onDataChange} notify={notify} />
      )}

      {/* TAB 5: SETTINGS */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveConfig}
          aria-busy={savingConfig}
          className="max-w-xl space-y-4 rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-slate-700" />
            <h3 className="text-lg font-extrabold text-slate-900">{ui.generalSettings}</h3>
          </div>

          <p className="text-xs text-slate-500">
            {ui.activeSeason} <strong className="text-slate-700">{ui.season(data.config.seasonName)}</strong>{ui.renameHint}{' '}
            <button
              type="button"
              onClick={() => setTab('data')}
              className="font-bold text-sky-700 hover:underline"
            >
              {ui.adminTabs.data}
            </button>
            .
          </p>
          <div>
            <label htmlFor="admin-region" className="text-xs font-bold text-slate-600">{ui.league}</label>
            <input
              id="admin-region"
              disabled={savingConfig}
              value={regionName}
              onChange={(e) => setRegionName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="admin-new-pin" className="text-xs font-bold text-slate-600">
              {ui.newPin}
            </label>
            <input
              id="admin-new-pin"
              disabled={savingConfig}
              autoComplete="new-password"
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder={ui.minPin}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          {configError && (
            <p role="alert" className="break-words rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">
              {configError}
            </p>
          )}
          <button
            type="submit"
            disabled={savingConfig}
            className="inline-flex items-center gap-2 rounded-xl bg-ink px-5 py-2.5 text-sm font-bold text-white hover:bg-ink-hover disabled:opacity-60"
          >
            {savingConfig ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {savingConfig ? ui.saving : ui.saveSettings}
          </button>
        </form>
      )}
    </div>
  );
}
