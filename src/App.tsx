import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  LayoutDashboard,
  ListOrdered,
  Lock,
  Trophy,
  Volleyball,
} from 'lucide-react';
import type { AppDataBundle, ResolvedTeam } from '../shared/types.js';
import { resolveTeam } from '../shared/normalize.js';
import { fetchAppData } from './api.js';
import { AdminView } from './components/AdminView.js';
import { DashboardView } from './components/DashboardView.js';
import { ResultsView } from './components/ResultsView.js';
import { ScheduleView } from './components/ScheduleView.js';
import { SchoolsView } from './components/SchoolsView.js';
import { StandingsView } from './components/StandingsView.js';
import { TeamBadge } from './components/TeamBadge.js';

type ActiveTab = 'dashboard' | 'standings' | 'results' | 'schedule' | 'schools' | 'admin';

const STORAGE_DIV = 'volleyscore_division_id';
const STORAGE_TEAM = 'volleyscore_team_id';

function teamOptionLabel(team: ResolvedTeam) {
  return !team.hasNameOverride && team.nickname
    ? `${team.nickname} (${team.name})`
    : team.displayName;
}

export function App() {
  const [data, setData] = useState<AppDataBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedDivisionId, setSelectedDivisionId] = useState<string>(
    () => localStorage.getItem(STORAGE_DIV) || 'benjamin-feminin-d3'
  );
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    () => localStorage.getItem(STORAGE_TEAM) || ''
  );

  const loadData = useCallback(async () => {
    try {
      const bundle = await fetchAppData();
      setData(bundle);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Keep valid division and team selected once data loads
  useEffect(() => {
    if (!data || data.divisions.length === 0) return;

    let divId = selectedDivisionId;
    if (!data.divisions.some((d) => d.id === divId)) {
      divId =
        data.divisions.find((d) => d.id === 'benjamin-feminin-d3')?.id || data.divisions[0].id;
      setSelectedDivisionId(divId);
    }
    localStorage.setItem(STORAGE_DIV, divId);

    const divTeams = data.teams.filter((t) => t.divisionId === divId);
    if (divTeams.length > 0 && !divTeams.some((t) => t.id === selectedTeamId)) {
      const nextTeam = divTeams[0].id;
      setSelectedTeamId(nextTeam);
      localStorage.setItem(STORAGE_TEAM, nextTeam);
    } else if (selectedTeamId) {
      localStorage.setItem(STORAGE_TEAM, selectedTeamId);
    }
  }, [data, selectedDivisionId, selectedTeamId]);

  const schoolMap = useMemo(
    () => new Map((data?.schools ?? []).map((s) => [s.id, s])),
    [data]
  );

  const resolvedTeams: ResolvedTeam[] = useMemo(
    () => (data ? data.teams.map((t) => resolveTeam(t, t.schoolId ? schoolMap.get(t.schoolId) : undefined)) : []),
    [data, schoolMap]
  );

  const currentDivision = useMemo(
    () => data?.divisions.find((d) => d.id === selectedDivisionId) ?? data?.divisions[0],
    [data, selectedDivisionId]
  );

  const divisionTeams = useMemo(
    () =>
      currentDivision
        ? resolvedTeams
            .filter((t) => t.divisionId === currentDivision.id)
            .sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'))
        : [],
    [resolvedTeams, currentDivision]
  );

  const followedTeam = useMemo(
    () => divisionTeams.find((t) => t.id === selectedTeamId) ?? divisionTeams[0],
    [divisionTeams, selectedTeamId]
  );

  const followedSchool = useMemo(
    () => data?.schools.find((s) => s.id === followedTeam?.schoolId),
    [data, followedTeam]
  );

  const divisionStandings = useMemo(
    () => data?.standings.find((s) => s.divisionId === currentDivision?.id),
    [data, currentDivision]
  );

  const divisionTournaments = useMemo(
    () =>
      data && currentDivision
        ? data.tournaments
            .filter((t) => t.divisionId === currentDivision.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [data, currentDivision]
  );

  const handleSelectDivision = (divId: string) => {
    setSelectedDivisionId(divId);
    localStorage.setItem(STORAGE_DIV, divId);
    const firstTeam = data?.teams.find((t) => t.divisionId === divId);
    if (firstTeam) {
      setSelectedTeamId(firstTeam.id);
      localStorage.setItem(STORAGE_TEAM, firstTeam.id);
    }
  };

  const handleSelectTeam = (teamId: string) => {
    setSelectedTeamId(teamId);
    localStorage.setItem(STORAGE_TEAM, teamId);
  };

  const handleFollowFromDirectory = (divId: string, teamId: string) => {
    setSelectedDivisionId(divId);
    setSelectedTeamId(teamId);
    localStorage.setItem(STORAGE_DIV, divId);
    localStorage.setItem(STORAGE_TEAM, teamId);
    setActiveTab('dashboard');
  };

  const accentColor = followedTeam?.primaryColor || '#0369a1';

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <Volleyball className="mx-auto h-10 w-10 animate-spin text-sky-600" />
          <p className="mt-3 text-sm font-semibold text-slate-600">
            Chargement de VolleyScore...
          </p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-extrabold text-slate-900">Serveur local indisponible</h1>
          <p className="mt-2 text-sm text-slate-600">{error || 'Impossible de joindre /api/data.'}</p>
          <button
            onClick={() => {
              setLoading(true);
              loadData();
            }}
            className="mt-5 rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white"
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div
          className="h-1 w-full transition-colors duration-300"
          style={{ backgroundColor: accentColor }}
        />
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col gap-3 py-3.5 lg:flex-row lg:items-center lg:justify-between">
            {/* Brand */}
            <div className="flex items-center justify-between gap-3">
              <button
                onClick={() => setActiveTab('dashboard')}
                className="flex items-center gap-2.5 text-left"
              >
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-sm transition-colors"
                  style={{ backgroundColor: accentColor }}
                >
                  <Volleyball className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-lg font-extrabold leading-none tracking-tight text-slate-900">
                    VolleyScore
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-slate-500">
                    {data.config.regionName} · {data.config.seasonName}
                  </div>
                </div>
              </button>

              {/* Quick Admin button on mobile */}
              <button
                onClick={() => setActiveTab('admin')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold lg:hidden ${
                  activeTab === 'admin'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Admin
              </button>
            </div>

            {/* Followed Division & Team Selector */}
            {data.divisions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-1 pl-3">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    Niveau
                  </span>
                  <select
                    value={currentDivision?.id || ''}
                    onChange={(e) => handleSelectDivision(e.target.value)}
                    className="rounded-xl bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 shadow-2xs focus:outline-none"
                  >
                    {data.divisions.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                {divisionTeams.length > 0 && (
                  <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1 pl-2">
                    {followedTeam && (
                      <TeamBadge
                        name={followedTeam.displayName}
                        primaryColor={followedTeam.primaryColor}
                        secondaryColor={followedTeam.secondaryColor}
                        size="sm"
                      />
                    )}
                    <select
                      value={followedTeam?.id || ''}
                      title={followedTeam && teamOptionLabel(followedTeam)}
                      onChange={(e) => handleSelectTeam(e.target.value)}
                      className="min-w-0 max-w-[260px] truncate rounded-xl bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 shadow-2xs focus:outline-none"
                    >
                      {divisionTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {teamOptionLabel(t)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary Navigation Tabs */}
          <nav className="-mb-px flex items-center gap-1 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'dashboard', label: 'Mon équipe', icon: LayoutDashboard },
                { id: 'standings', label: 'Classement', icon: ListOrdered },
                { id: 'results', label: 'Résultats', icon: Trophy },
                { id: 'schedule', label: 'Horaire', icon: Calendar },
                { id: 'schools', label: 'Écoles', icon: Building2 },
                { id: 'admin', label: 'Admin / PDF', icon: Lock },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition ${
                    active
                      ? 'text-slate-900'
                      : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                  }`}
                  style={active ? { borderColor: accentColor, color: accentColor } : undefined}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {activeTab === 'admin' ? (
          <AdminView data={data} onDataChange={setData} onRefresh={loadData} />
        ) : activeTab === 'schools' ? (
          <SchoolsView
            schools={data.schools}
            teams={resolvedTeams}
            divisions={data.divisions}
            onFollowTeam={handleFollowFromDirectory}
          />
        ) : !currentDivision ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <h2 className="text-lg font-extrabold text-slate-900">Aucune donnée importée</h2>
            <p className="mt-1 text-sm text-slate-500">
              Rendez-vous dans <strong>Admin / PDF</strong> pour importer votre calendrier maître.
            </p>
          </div>
        ) : activeTab === 'dashboard' && followedTeam ? (
          <DashboardView
            division={currentDivision}
            team={followedTeam}
            teams={divisionTeams}
            school={followedSchool}
            schools={data.schools}
            standings={divisionStandings}
            tournaments={divisionTournaments}
            onNavigate={(t) => setActiveTab(t)}
          />
        ) : activeTab === 'standings' ? (
          <StandingsView
            division={currentDivision}
            standings={divisionStandings}
            tournaments={divisionTournaments}
            teams={resolvedTeams}
            schools={data.schools}
            followedTeamId={followedTeam?.id || ''}
            onSelectTeam={handleSelectTeam}
          />
        ) : activeTab === 'results' ? (
          <ResultsView
            division={currentDivision}
            tournaments={divisionTournaments}
            teams={resolvedTeams}
            schools={data.schools}
            followedTeam={followedTeam}
          />
        ) : (
          <ScheduleView
            division={currentDivision}
            schools={data.schools}
            tournaments={divisionTournaments}
            onOpenResults={() => setActiveTab('results')}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white py-4 text-center text-xs text-slate-500">
        VolleyScore · Données sauvegardées localement (JSON) · {data.config.regionName}
      </footer>
    </div>
  );
}
export default App;
