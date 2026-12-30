import { useI18n } from '../i18n.js';
import { ExternalLink, FileText } from 'lucide-react';

/** Opens the official RSEQ PDF a standings or results sheet was imported from. */
export function SourcePdfLink({
  url,
  title,
  className = 'rounded-xl px-3 py-2 sm:px-3.5',
}: {
  url?: string;
  title: string;
  /** Size of the button: rounding and padding. */
  className?: string;
}) {
  const ui = useI18n();
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      hrefLang="fr-CA"
      aria-label={`${ui.pdf} — ${title}`}
      title={title}
      className={`touch-target inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-slate-300 bg-surface text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 ${className}`}
    >
      <FileText className="h-4 w-4 text-rose-600" />
      <span className="sm:hidden">PDF</span>
      <span className="max-sm:hidden">{ui.pdf}</span>
      <ExternalLink className="h-3 w-3 opacity-60" />
    </a>
  );
}
