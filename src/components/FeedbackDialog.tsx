import { useId, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mail,
  MessageSquarePlus,
  Send,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n.js';
import { CONTACT_EMAIL, FEEDBACK_ENDPOINT } from '../site.js';

export interface FeedbackContext {
  page: string;
  division?: string;
  team?: string;
}

interface FeedbackDialogProps {
  context: FeedbackContext;
  onDismiss: () => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function showDialog(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  dialog.showModal();
  return () => dialog.close();
}

export function FeedbackDialog({ context, onDismiss }: FeedbackDialogProps) {
  const ui = useI18n();
  const titleId = useId();
  const messageId = useId();
  const emailId = useId();

  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [includeContext, setIncludeContext] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorKind, setErrorKind] = useState<'short' | 'email' | 'network' | null>(null);

  const contextSummary = [
    context.division ? ui.division(context.division) : undefined,
    context.team,
  ]
    .filter(Boolean)
    .join(' · ');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedMessage = message.trim();
    const trimmedEmail = email.trim();

    if (trimmedMessage.length < 5) {
      setErrorKind('short');
      return;
    }
    if (trimmedEmail && !EMAIL_RE.test(trimmedEmail)) {
      setErrorKind('email');
      return;
    }

    setErrorKind(null);
    setSubmitting(true);
    try {
      const res = await fetch(FEEDBACK_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmedMessage,
          email: trimmedEmail || undefined,
          website,
          ...(includeContext
            ? {
                context: {
                  page: context.page,
                  division: context.division,
                  team: context.team,
                  language: ui.language,
                },
              }
            : {}),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setSent(true);
    } catch {
      setErrorKind('network');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={showDialog}
      aria-labelledby={titleId}
      onCancel={onDismiss}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onDismiss();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100%-2rem))] overflow-hidden rounded-3xl border border-slate-200 bg-surface text-slate-900 shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <div className="h-1.5 shrink-0 bg-brand" />

        {/* Header */}
        <div className="shrink-0 border-b border-slate-200/80 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <MessageSquarePlus className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-lg font-extrabold tracking-tight sm:text-xl">
                {ui.feedbackDialogTitle}
              </h2>
            </div>
            <button
              type="button"
              aria-label={ui.close}
              onClick={onDismiss}
              className="touch-target rounded-full bg-slate-100 p-2 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {sent ? (
            <div className="space-y-4 py-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-slate-900">{ui.feedbackSentTitle}</h3>
                <p className="text-sm text-slate-600">{ui.feedbackSentText}</p>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                className="rounded-xl bg-ink px-5 py-2.5 text-sm font-bold text-white transition hover:bg-ink-hover"
              >
                {ui.close}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Honeypot field for bots */}
              <div aria-hidden="true" className="hidden">
                <label>
                  Website
                  <input
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                  />
                </label>
              </div>

              {includeContext && contextSummary && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 py-1.5 pl-3 pr-1.5 text-xs text-slate-500">
                  <p className="min-w-0 truncate">
                    <span className="font-semibold text-slate-600">{ui.feedbackContextAttached}</span>{' '}
                    {contextSummary}
                  </p>
                  <button
                    type="button"
                    aria-label={ui.feedbackRemoveContext}
                    title={ui.feedbackRemoveContext}
                    onClick={() => setIncludeContext(false)}
                    className="touch-target shrink-0 rounded-lg p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              <div>
                <label htmlFor={messageId} className="block text-xs font-bold text-slate-700">
                  {ui.feedbackMessageLabel}
                </label>
                <textarea
                  id={messageId}
                  rows={4}
                  maxLength={2000}
                  required
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (errorKind === 'short') setErrorKind(null);
                  }}
                  placeholder={ui.feedbackMessagePlaceholder}
                  className="mt-1.5 w-full resize-y rounded-2xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
              </div>

              <div>
                <label htmlFor={emailId} className="block text-xs font-bold text-slate-700">
                  {ui.feedbackEmailLabel}
                </label>
                <input
                  id={emailId}
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorKind === 'email') setErrorKind(null);
                  }}
                  placeholder={ui.feedbackEmailPlaceholder}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                />
                <p className="mt-1 text-xs text-slate-500">{ui.feedbackEmailHint}</p>
              </div>

              {errorKind && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  {errorKind === 'short' && ui.feedbackTooShort}
                  {errorKind === 'email' && ui.feedbackInvalidEmail}
                  {errorKind === 'network' && (
                    <>
                      {ui.feedbackError}{' '}
                      <a
                        href={`mailto:${CONTACT_EMAIL}`}
                        className="font-bold underline underline-offset-2"
                      >
                        {CONTACT_EMAIL}
                      </a>
                      .
                    </>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white transition hover:bg-ink-hover disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{ui.feedbackSending}</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>{ui.feedbackSend}</span>
                  </>
                )}
              </button>

              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
                <Mail className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {ui.feedbackDirectEmail}{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-semibold text-sky-700 hover:underline"
                  >
                    {CONTACT_EMAIL}
                  </a>
                </span>
              </p>
            </form>
          )}
        </div>
      </div>
    </dialog>
  );
}
