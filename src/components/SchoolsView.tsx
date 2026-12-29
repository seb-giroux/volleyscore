import { useState } from 'react';
import { ExternalLink, MapPin, Search, Shield, Users } from 'lucide-react';
import type { Division, ResolvedTeam, School } from '../../shared/types.js';
import { buildGoogleMapsUrl, formatSchoolAddress } from '../utils.js';
import { TeamBadge } from './TeamBadge.js';

interface SchoolsViewProps {
  schools: School[];
  teams: ResolvedTeam[];
  divisions: Division[];
  onFollowTeam: (divisionId: string, teamId: string) => void;
}

export function SchoolsView({ schools, teams, divisions, onFollowTeam }: SchoolsViewProps) {
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const divMap = new Map(divisions.map((d) => [d.id, d]));
  const uniqueLevels = Array.from(new Set(divisions.map((d) => d.level)));

  const teamMatchesFilter = (t: ResolvedTeam) => {
    if (!levelFilter) return true;
    if (levelFilter.startsWith('level:')) {
      return divMap.get(t.divisionId)?.level === levelFilter.slice('level:'.length);
    }
    if (levelFilter.startsWith('div:')) {
      return t.divisionId === levelFilter.slice('div:'.length);
    }
    return true;
  };

  const filtered = schools.filter((s) => {
    const schoolTeams = teams.filter((t) => t.schoolId === s.id);
    if (levelFilter && !schoolTeams.some(teamMatchesFilter)) {
      return false;
    }
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.city.toLowerCase().includes(q) ||
      (s.nickname?.toLowerCase().includes(q) ?? false) ||
      s.aliases.some((a) => a.toLowerCase().includes(q)) ||
      schoolTeams.some((t) => t.displayName.toLowerCase().includes(q) || t.name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Écoles participantes ({filtered.length}
            {filtered.length !== schools.length ? ` / ${schools.length}` : ''})
          </h2>
          <p className="text-sm text-slate-600">
            Adresses des gymnases, couleurs officielles et équipes inscrites par école
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher école, ville, équipe..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 sm:w-60 focus:border-sky-500 focus:outline-none"
          >
            <option value="">Tous les niveaux</option>
            <optgroup label="Par niveau">
              {uniqueLevels.map((lvl) => (
                <option key={lvl} value={`level:${lvl}`}>
                  {lvl} (toutes divisions)
                </option>
              ))}
            </optgroup>
            <optgroup label="Par division">
              {divisions.map((d) => (
                <option key={d.id} value={`div:${d.id}`}>
                  {d.name}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((school) => {
          const schoolTeams = teams
            .filter((t) => t.schoolId === school.id && teamMatchesFilter(t))
            .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
          return (
            <article
              key={school.id}
              className="flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm"
            >
              <div>
                <div
                  className="h-2 w-full"
                  style={{
                    background: `linear-gradient(90deg, ${school.primaryColor} 0%, ${school.primaryColor} 75%, ${school.secondaryColor} 75%, ${school.secondaryColor} 100%)`,
                  }}
                />
                <div className="p-5">
                  <div className="flex items-start gap-3">
                    <TeamBadge
                      name={school.name}
                      primaryColor={school.primaryColor}
                      secondaryColor={school.secondaryColor}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-slate-900 leading-snug">{school.name}</h3>
                      {school.nickname && (
                        <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                          <Shield className="h-3 w-3" />
                          {school.nickname}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex items-start gap-1.5 text-xs text-slate-600">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{formatSchoolAddress(school)}</span>
                  </div>

                  {schoolTeams.length > 0 && (
                    <div className="mt-4">
                      <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                        <Users className="h-3 w-3" />
                        <span>{schoolTeams.length} équipe{schoolTeams.length > 1 ? 's' : ''}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {schoolTeams.map((t) => {
                          const div = divMap.get(t.divisionId);
                          return (
                            <button
                              key={t.id}
                              onClick={() => onFollowTeam(t.divisionId, t.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
                              title={`Suivre ${t.name} (${div?.name || t.divisionId})`}
                            >
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: t.primaryColor }}
                              />
                              <span>{t.displayName}</span>
                              {div && (
                                <span className="rounded bg-white px-1 text-[10px] font-bold text-slate-400 border border-slate-200/70">
                                  {div.name}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
                <a
                  href={buildGoogleMapsUrl(school)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:text-sky-900 hover:underline"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Itinéraire Google Maps
                  <ExternalLink className="h-3 w-3 opacity-70" />
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
