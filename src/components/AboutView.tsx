import type { ReactNode } from 'react';
import { Database, ExternalLink, Github, MessageSquarePlus, Sparkles, Users } from 'lucide-react';

const REPO_URL = 'https://github.com/seb-giroux/volleyscore';
const NEW_ISSUE_URL = `${REPO_URL}/issues/new`;
const RSEQ_VOLLEYBALL_URL = 'https://ce.rseq.ca/secondaire/volleyball/';

const PEOPLE = [
  { name: 'Sébastien Giroux', initials: 'SG', role: 'Créateur' },
  { name: 'Léane Giroux-Genesse', initials: 'LG', role: 'Contributrice' },
];

function formatPublishedAt(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('fr-CA', { dateStyle: 'long', timeStyle: 'short' });
}

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-slate-200/80 bg-surface p-5 shadow-sm sm:p-6">
      <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
        <span className="text-sky-600">{icon}</span>
        {title}
      </h3>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">{children}</div>
    </section>
  );
}

export function AboutView({
  regionName,
  publishedAt,
}: {
  regionName: string;
  /** When the static site was published (absent on the local server). */
  publishedAt?: string;
}) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">À propos de VolleyScore</h2>
        <p className="mt-1 text-sm text-slate-600">
          VolleyScore permet de suivre une équipe de volleyball scolaire du {regionName} tout au long
          de la saison : classements, résultats des tournois et horaire.
        </p>
      </div>

      <Card icon={<Users className="h-5 w-5" />} title="Équipe">
        <ul className="grid gap-3 sm:grid-cols-2">
          {PEOPLE.map((person) => (
            <li
              key={person.name}
              className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3"
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-white"
              >
                {person.initials}
              </span>
              <span>
                <span className="block font-bold text-slate-900">{person.name}</span>
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {person.role}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card icon={<Database className="h-5 w-5" />} title="Source des données">
        <p>
          Toutes les informations (calendrier, résultats des tournois et classements) proviennent du{' '}
          {regionName}. Chaque classement et chaque feuille de résultats offre un lien vers le PDF
          officiel publié par le RSEQ. En cas de différence, les documents du RSEQ font foi.
        </p>
        {publishedAt && <p>Données mises à jour le {formatPublishedAt(publishedAt)}.</p>}
        <a
          href={RSEQ_VOLLEYBALL_URL}
          target="_blank"
          rel="noreferrer"
          className="touch-target inline-flex items-center gap-1.5 font-semibold text-sky-700 hover:underline"
        >
          Volleyball sur le site du RSEQ
          <ExternalLink className="h-3.5 w-3.5 opacity-70" />
        </a>
      </Card>

      <Card icon={<Sparkles className="h-5 w-5" />} title="Développement">
        <p>
          Le portail est développé avec l'aide de l'intelligence artificielle. Son code source est
          public sur GitHub.
        </p>
      </Card>

      <Card icon={<MessageSquarePlus className="h-5 w-5" />} title="Une demande ou un commentaire?">
        <p>
          Une erreur dans les données, un bogue ou une idée d'amélioration? Toute demande ou
          rétroaction peut être faite facilement à partir du dépôt GitHub, en y ouvrant une
          « issue » (un compte GitHub gratuit est requis).
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <a
            href={NEW_ISSUE_URL}
            target="_blank"
            rel="noreferrer"
            className="touch-target inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white transition hover:opacity-90"
          >
            <MessageSquarePlus className="h-4 w-4" />
            Faire une demande
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="touch-target inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-surface px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <Github className="h-4 w-4" />
            Voir le dépôt GitHub
          </a>
        </div>
      </Card>
    </div>
  );
}
