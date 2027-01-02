import { useI18n } from '../i18n.js';
import { CONTACT_EMAIL } from '../site.js';
import type { ReactNode } from 'react';
import { Database, ExternalLink, Github, Info, Mail, MessageSquarePlus, Sparkles, Users } from 'lucide-react';

const REPO_URL = 'https://github.com/seb-giroux/volleyscore';
const RSEQ_VOLLEYBALL_URL = 'https://ce.rseq.ca/secondaire/volleyball/';

const PEOPLE = [
  { name: 'Sébastien Giroux', initials: 'SG', role: 'creator' },
  { name: 'Léane Giroux-Genesse', initials: 'LG', role: 'contributor' },
] as const;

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
  onOpenFeedback,
}: {
  regionName: string;
  onOpenFeedback: () => void;
}) {
  const ui = useI18n();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">{ui.aboutTitle}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {ui.aboutText(regionName)}
        </p>
      </div>

      <Card icon={<Users className="h-5 w-5" />} title={ui.developmentTeam}>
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
                  {ui[person.role]}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card icon={<Database className="h-5 w-5" />} title={ui.source}>
        <p>
          {ui.sourceText(regionName)}
        </p>
        <a
          href={RSEQ_VOLLEYBALL_URL}
          target="_blank"
          rel="noreferrer"
          className="touch-target inline-flex items-center gap-1.5 font-semibold text-sky-700 hover:underline"
        >
          {ui.rseqSite}
          <ExternalLink className="h-3.5 w-3.5 opacity-70" />
        </a>
      </Card>

      <Card icon={<Info className="h-5 w-5" />} title={ui.independentTitle}>
        <p>{ui.independenceText(regionName)}</p>
        <p>{ui.disclaimerText}</p>
        <p>{ui.namesText}</p>
      </Card>

      <Card icon={<Sparkles className="h-5 w-5" />} title={ui.aiTitle}>
        <p>{ui.developmentText}</p>
        <p>{ui.translationNotice}</p>
      </Card>

      <Card icon={<MessageSquarePlus className="h-5 w-5" />} title={ui.feedback}>
        <p>
          {ui.feedbackText}
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenFeedback}
            className="touch-target inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white transition hover:bg-ink-hover"
          >
            <MessageSquarePlus className="h-4 w-4" />
            {ui.sendFeedback}
          </button>
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="touch-target inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-surface px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <Mail className="h-4 w-4" />
            {CONTACT_EMAIL}
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="touch-target inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-surface px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <Github className="h-4 w-4" />
            {ui.github}
          </a>
        </div>
      </Card>
    </div>
  );
}
