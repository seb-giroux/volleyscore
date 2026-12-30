import { useAdminI18n } from '../adminMessages.js';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  FileText,
  GitMerge,
  History,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Save,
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
import { linkTeamToSchool, normalizeTeamSuffix, resolveTeam } from '../../shared/normalize.js';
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

export function AdminView({ data, tab, onDataChange, onRefresh }: AdminViewProps) {
  const ui = useAdminI18n();
  const [authed, setAuthed] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState<Error | null>(null);

  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // PDF Import state
  const [pdfTypeHint, setPdfTypeHint] = useState<'' | 'calendar' | 'standings' | 'results' | 'schedule'>('');
  const [parsing, setParsing] = useState(false);
  const [savingImport, setSavingImport] = useState(false);
  const [draft, setDraft] = useState<ParsedPdfPayload | null>(null);

  // Teams management state
  const [teamDivFilter, setTeamDivFilter] = useState<string>(
    data.divisions.find((d) => d.id === 'benjamin-feminin-d3')?.id || data.divisions[0]?.id || ''
  );
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [mergeSourceId, setMergeSourceId] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');

  // Schools management state
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolLevelFilter, setSchoolLevelFilter] = useState('');
  const [editingSchool, setEditingSchool] = useState<Partial<School> | null>(null);

  // Settings state
  const [regionName, setRegionName] = useState(data.config.regionName);
  const [newPin, setNewPin] = useState('');

  useEffect(() => {
    adminVerify()
      .then((ok) => setAuthed(ok))
      .finally(() => setCheckingAuth(false));
  }, []);

  // Switching or restoring a season replaces the divisions: keep the team filter valid
  useEffect(() => {
    if (data.divisions.some((d) => d.id === teamDivFilter)) return;
    setTeamDivFilter(
      data.divisions.find((d) => d.id === 'benjamin-feminin-d3')?.id || data.divisions[0]?.id || ''
    );
  }, [data.divisions, teamDivFilter]);

  const notify = (kind: 'success' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 5000);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      await adminLogin(pinInput);
      setAuthed(true);
      setPinInput('');
    } catch (err) {
      setLoginError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleLogout = async () => {
    await adminLogout();
    setAuthed(false);
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setParsing(true);
    setDraft(null);
    try {
      const parsed = await parsePdfFile(file, pdfTypeHint);
      setDraft(parsed);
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

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeam) return;
    try {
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
    } catch (err) {
      notify('error', ui.errorText(err, ui.saveError));
    }
  };

  const handleMergeTeams = async () => {
    if (!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId) return;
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
    }
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSchool || !editingSchool.name?.trim()) return;
    try {
      await saveSchoolApi(editingSchool);
      await onRefresh();
      setEditingSchool(null);
      const name = editingSchool.name;
      notify('success', ui.tr(`École « ${name} » enregistrée.`, `School “${name}” saved.`, `Escuela «${name}» guardada.`));
    } catch (err) {
      notify('error', ui.errorText(err, ui.saveError));
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateConfigApi({
        regionName,
        newPin: newPin.trim() || undefined,
      });
      await onRefresh();
      setNewPin('');
      notify('success', ui.settingsSaved);
    } catch (err) {
      notify('error', ui.errorText(err, ui.saveError));
    }
  };

  if (checkingAuth) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-surface p-12 text-center text-sm text-slate-500">
        {ui.checkingSession}
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200/80 bg-surface p-8 shadow-sm">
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
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
              {ui.pin}
            </label>
            <input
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
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-700">
              {ui.errorText(loginError, ui.invalidPin)}
            </p>
          )}
          <button
            type="submit"
            className="w-full rounded-xl bg-ink py-2.5 text-sm font-bold text-white transition hover:bg-ink-hover"
          >
            {ui.unlock}
          </button>
          <p className="text-center text-xs text-slate-400">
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
  const divTeams = resolvedTeams
    .filter((t) => t.divisionId === teamDivFilter)
    .sort((a, b) => a.name.localeCompare(b.name, ui.locale));
  const divisionMap = new Map(data.divisions.map((d) => [d.id, d]));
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
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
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
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                  active
                    ? 'bg-ink text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                {ui.adminTabs[item.id]}
                {item.count !== undefined && ` (${item.count})`}
              </a>
            );
          })}
        </div>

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
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-semibold ${
            toast.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {toast.kind === 'success' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <AlertTriangle className="h-4 w-4" />
            )}
            {toast.text}
          </span>
          <button onClick={() => setToast(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1: PDF IMPORT & REVIEW */}
      {tab === 'import' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200/80 bg-surface p-6 shadow-sm">
            <h3 className="text-lg font-extrabold text-slate-900">
              {ui.importPdf}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              {ui.importHint}
            </p>

            <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center">
              <select
                value={pdfTypeHint}
                onChange={(e) => setPdfTypeHint(e.target.value as any)}
                className="rounded-xl border border-slate-300 bg-surface px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:border-sky-500 focus:outline-none"
              >
                <option value="">{ui.detectType}</option>
                <option value="calendar">{ui.masterSchedule}</option>
                <option value="standings">{ui.overall}</option>
                <option value="results">{ui.pdfTypes.results}</option>
                <option value="schedule">{ui.pdfTypes.schedule}</option>
              </select>

              <label className="flex flex-1 cursor-pointer items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/50 px-6 py-4 text-sm font-bold text-sky-800 transition hover:bg-sky-50">
                <Upload className="h-5 w-5" />
                <span>{parsing ? ui.parsing : ui.selectPdf}</span>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  disabled={parsing}
                  className="hidden"
                  onChange={(e) => {
                    handleFileSelected(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          <RseqImportPanel
            data={data}
            onDataChange={onDataChange}
            notify={notify}
            onReview={(payload) => {
              setDraft(payload);
              const name = payload.fileName;
              notify('success', `${ui.tr(`Fichier « ${name} » analysé.`, `File “${name}” processed.`, `Archivo «${name}» analizado.`)} ${ui.reviewFirst}`);
              window.setTimeout(
                () => document.getElementById('import-draft')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                50
              );
            }}
          />

          {/* Interactive Review & Edit Screen */}
          {draft && (
            <div id="import-draft" className="rounded-3xl border-2 border-sky-300 bg-surface p-6 shadow-md space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-extrabold uppercase text-sky-800">
                      {ui.pdfTypes[draft.type]}
                    </span>
                    <span className="text-xs font-medium text-slate-500">{draft.fileName}</span>
                  </div>
                  <h4 className="mt-1 text-lg font-extrabold text-slate-900">
                    {ui.reviewLocal}
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setDraft(null)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {ui.cancel}
                  </button>
                  <button
                    onClick={handleCommitDraft}
                    disabled={savingImport}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 dark:hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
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
                      <label className="text-xs font-bold text-slate-600">{ui.category}</label>
                      <input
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
                      <label className="text-xs font-bold text-slate-600">{ui.label}</label>
                      <input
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
                      <label className="text-xs font-bold text-slate-600">{ui.tournamentNumber}</label>
                      <input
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

                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full min-w-[700px] text-xs">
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
                      <label className="text-xs font-bold text-slate-600">{ui.category}</label>
                      <input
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
                      <label className="text-xs font-bold text-slate-600">{ui.dateText}</label>
                      <input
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
                      <label className="text-xs font-bold text-slate-600">{ui.isoDate}</label>
                      <input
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
                      <label className="text-xs font-bold text-slate-600">{ui.venue}</label>
                      <input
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
                            <span className="font-bold text-slate-400">#{st.slot}</span>
                            <input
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
                              className="flex-1 rounded border border-slate-200 px-2 py-1 font-semibold"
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
                        className="text-xs font-semibold text-rose-600 hover:underline"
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

          {/* Recent Import History */}
          <div className="rounded-3xl border border-slate-200/80 bg-surface p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" />
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
                {ui.importHistory} ({data.imports.length})
              </h3>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {data.imports.slice(0, 10).map((imp) => (
                <div
                  key={imp.id}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between text-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="h-4 w-4 text-sky-600 shrink-0" />
                    <div>
                      <span className="font-bold text-slate-900">{imp.fileName}</span>
                      <p className="text-xs text-slate-500">{imp.summary}</p>
                    </div>
                  </div>
                  <span className="text-xs tabular-nums text-slate-400">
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
        <div className="space-y-6">
          <div className="flex flex-col gap-3 rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-extrabold text-slate-900">{ui.teamsByCategory}</h3>
              <p className="text-xs text-slate-500">
                {ui.suffixHint}
              </p>
            </div>
            <select
              value={teamDivFilter}
              onChange={(e) => setTeamDivFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-surface px-3.5 py-2 text-sm font-semibold text-slate-800"
            >
              {data.divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {ui.division(d.name)}
                </option>
              ))}
            </select>
          </div>

          {/* Merge Duplicate/Renamed Teams Box */}
          <div className="rounded-3xl border border-amber-200 bg-amber-50/50 p-5">
            <div className="flex items-center gap-2 text-sm font-extrabold text-amber-900">
              <GitMerge className="h-4 w-4" />
              {ui.mergeTeams}
            </div>
            <p className="mt-1 text-xs text-amber-800/80">
              {ui.mergeHint}
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                value={mergeSourceId}
                onChange={(e) => setMergeSourceId(e.target.value)}
                className="flex-1 rounded-xl border border-amber-300 bg-surface px-3 py-2 text-xs font-semibold"
              >
                <option value="">{ui.mergeSource}</option>
                {divTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <span className="text-center text-xs font-bold text-amber-700">{ui.mergeInto}</span>
              <select
                value={mergeTargetId}
                onChange={(e) => setMergeTargetId(e.target.value)}
                className="flex-1 rounded-xl border border-amber-300 bg-surface px-3 py-2 text-xs font-semibold"
              >
                <option value="">{ui.mergeTarget}</option>
                {divTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button
                onClick={handleMergeTeams}
                disabled={!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId}
                className="rounded-xl bg-amber-700 dark:bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-800 dark:hover:bg-amber-500 disabled:opacity-40"
              >
                {ui.merge}
              </button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {divTeams.map((t) => {
              const sc = t.schoolId ? schoolMap.get(t.schoolId) : undefined;
              return (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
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
                        <span className="truncate font-bold text-slate-900">{t.displayName}</span>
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
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                              {ui.inherited}
                            </span>
                          )
                        )}
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        {sc?.name || ui.noLinkedSchool}
                      </div>
                      {t.aliases.length > 0 && (
                        <div className="mt-0.5 truncate text-[11px] text-slate-400">
                          {ui.aliases} {t.aliases.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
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
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                  <form
                    onSubmit={handleSaveTeam}
                    className="w-full max-w-lg rounded-3xl bg-surface p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <TeamBadge
                          name={previewName}
                          primaryColor={previewPrimary}
                          secondaryColor={previewSecondary}
                          size="md"
                        />
                        <div>
                          <h4 className="text-lg font-extrabold text-slate-900">
                            {ui.editTeam}
                          </h4>
                          <p className="break-words text-xs text-slate-500" aria-live="polite">
                            {ui.preview} {previewName}
                          </p>
                        </div>
                      </div>
                      <button type="button" onClick={() => setEditingTeam(null)}>
                        <X className="h-5 w-5 text-slate-400" />
                      </button>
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
                        value={(linkedSchool ? editingTeam.suffix : editingTeam.name) ?? ''}
                        onChange={(e) =>
                          setEditingTeam({
                            ...editingTeam,
                            [linkedSchool ? 'suffix' : 'name']: e.target.value || undefined,
                          })
                        }
                        placeholder={linkedSchool ? ui.suffixExample : ui.teamName}
                        required={!linkedSchool}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm placeholder:text-slate-400"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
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
                            <label className="text-xs font-bold text-slate-600">
                              {ui.primary}
                            </label>
                            <div className="mt-1 flex items-center gap-2">
                              <input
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
                            <label className="text-xs font-bold text-slate-600">
                              {ui.secondary}
                            </label>
                            <div className="mt-1 flex items-center gap-2">
                              <input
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
                      <label className="text-xs font-bold text-slate-600">
                        {ui.pdfAliases}
                      </label>
                      <input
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

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingTeam(null)}
                        className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700"
                      >
                        {ui.cancel}
                      </button>
                      <button
                        type="submit"
                        className="rounded-xl bg-ink px-5 py-2 text-sm font-bold text-white hover:bg-ink-hover"
                      >
                        {ui.save}
                      </button>
                    </div>
                  </form>
                </div>
              );
            })()}
        </div>
      )}

      {/* TAB 3: SCHOOLS */}
      {tab === 'schools' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center flex-1">
              <input
                enterKeyHint="search"
                aria-label={ui.filter}
                type="search"
                value={schoolSearch}
                onChange={(e) => setSchoolSearch(e.target.value)}
                placeholder={`${ui.filter}...`}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm sm:w-64 focus:border-sky-500 focus:outline-none"
              />
              <select
                value={schoolLevelFilter}
                onChange={(e) => setSchoolLevelFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-surface px-3.5 py-2 text-sm font-semibold text-slate-800 sm:w-64 focus:border-sky-500 focus:outline-none"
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
              {(schoolSearch || schoolLevelFilter) && (
                <span className="text-xs font-semibold text-slate-500">
                  {ui.schoolCount(filteredSchools.length)}
                </span>
              )}
            </div>
            <button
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
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white hover:bg-ink-hover"
            >
              <Plus className="h-4 w-4" />
              {ui.addSchool}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredSchools.map((s) => {
              const associatedTeams = resolvedTeams
                .filter((t) => t.schoolId === s.id && teamMatchesSchoolFilter(t))
                .sort((a, b) => a.name.localeCompare(b.name, ui.locale));
              return (
                <div
                  key={s.id}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-xs"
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
                        <div className="truncate font-bold text-slate-900">
                          {s.name}
                          {s.shortName && (
                            <span className="ml-1.5 text-xs font-semibold text-slate-500">« {s.shortName} »</span>
                          )}
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {s.address}, {s.city} {s.postalCode}
                        </div>
                      </div>
                    </div>
                    <button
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
                            onClick={() => {
                              setTeamDivFilter(t.divisionId);
                              setTab('teams');
                              openEditTeam(t.id);
                            }}
                            title={`${ui.editTeam} ${t.name} (${div ? ui.division(div.name) : t.divisionId})`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-900"
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: t.primaryColor }}
                            />
                            <span>{t.displayName}</span>
                            {div && (
                              <span className="rounded bg-surface px-1 py-0.2 text-[10px] font-bold text-slate-400 border border-slate-200/70">
                                {ui.division(div.name)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="border-t border-slate-100 pt-2 text-[11px] italic text-slate-400">
                      {ui.noTeams}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {editingSchool && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <form
                onSubmit={handleSaveSchool}
                className="w-full max-w-lg rounded-3xl bg-surface p-6 shadow-xl space-y-3.5 max-h-[90vh] overflow-y-auto"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-lg font-extrabold text-slate-900">
                    {editingSchool.id ? ui.editSchool : ui.newSchool}
                  </h4>
                  <button type="button" onClick={() => setEditingSchool(null)}>
                    <X className="h-5 w-5 text-slate-400" />
                  </button>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-600">{ui.fullName}</label>
                  <input
                    value={editingSchool.name || ''}
                    onChange={(e) => setEditingSchool({ ...editingSchool, name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-600">{ui.shortName}</label>
                  <input
                    value={editingSchool.shortName || ''}
                    onChange={(e) => setEditingSchool({ ...editingSchool, shortName: e.target.value })}
                    placeholder={ui.shortExample}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    {ui.shortHint}
                  </p>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-600">
                    {ui.sportsName}
                  </label>
                  <input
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
                  <label className="text-xs font-bold text-slate-600">{ui.street}</label>
                  <input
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
                    <label className="text-xs font-bold text-slate-600">{ui.city}</label>
                    <input
                      autoComplete="off"
                      value={editingSchool.city || ''}
                      onChange={(e) => setEditingSchool({ ...editingSchool, city: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600">{ui.postalCode}</label>
                    <input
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
                    <label className="text-xs font-bold text-slate-600">{ui.primary}</label>
                    <input
                      type="color"
                      value={editingSchool.primaryColor || '#1d4ed8'}
                      onChange={(e) =>
                        setEditingSchool({ ...editingSchool, primaryColor: e.target.value })
                      }
                      className="mt-1 h-9 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600">{ui.secondary}</label>
                    <input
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
                  <label className="text-xs font-bold text-slate-600">
                    {ui.pdfAliases}
                  </label>
                  <input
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

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingSchool(null)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700"
                  >
                    {ui.cancel}
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-ink px-5 py-2 text-sm font-bold text-white hover:bg-ink-hover"
                  >
                    {ui.save}
                  </button>
                </div>
              </form>
            </div>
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
          className="max-w-xl rounded-3xl border border-slate-200/80 bg-surface p-6 shadow-sm space-y-4"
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
            <label className="text-xs font-bold text-slate-600">{ui.league}</label>
            <input
              value={regionName}
              onChange={(e) => setRegionName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">
              {ui.newPin}
            </label>
            <input
              autoComplete="new-password"
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder={ui.minPin}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-ink px-5 py-2.5 text-sm font-bold text-white hover:bg-ink-hover"
          >
            <Save className="h-4 w-4" />
            {ui.saveSettings}
          </button>
        </form>
      )}
    </div>
  );
}
