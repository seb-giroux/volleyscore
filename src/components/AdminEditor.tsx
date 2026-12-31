import { useId, useState, type ReactNode } from 'react';
import { LoaderCircle, X } from 'lucide-react';
import { useAdminI18n } from '../adminMessages.js';

interface AdminEditorProps {
  title: string;
  children: ReactNode;
  onDismiss: () => void;
  onSave: () => Promise<void>;
}

function openEditor(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  dialog.showModal();
  dialog.querySelector<HTMLElement>('input, select')?.focus();
  return () => dialog.close();
}

function focusError(message: HTMLParagraphElement | null) {
  message?.focus();
}

export function AdminEditor({ title, children, onDismiss, onSave }: AdminEditorProps) {
  const ui = useAdminI18n();
  const titleId = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      await onSave();
    } catch (err) {
      setError(ui.errorText(err, ui.saveError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={openEditor}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onDismiss();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (!saving) onDismiss();
        }
      }}
      className="m-auto w-full max-w-lg overflow-hidden rounded-3xl bg-surface text-slate-900 shadow-xl backdrop:bg-black/50"
    >
      <form onSubmit={submit} aria-busy={saving} className="flex max-h-[90dvh] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <h4 id={titleId} className="text-lg font-extrabold">{title}</h4>
          <button
            type="button"
            aria-label={ui.close}
            disabled={saving}
            onClick={onDismiss}
            className="touch-target rounded-full bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain">
          <fieldset disabled={saving} className="min-w-0 px-5 py-4">
            {children}
          </fieldset>
        </div>
        <div className="space-y-3 border-t border-slate-200 px-5 py-3">
          {error && (
            <p
              ref={focusError}
              tabIndex={-1}
              role="alert"
              className="max-h-24 overflow-auto break-words rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800"
            >
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onDismiss}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              {ui.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-ink px-5 py-2 text-sm font-bold text-white hover:bg-ink-hover disabled:opacity-60"
            >
              {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {saving ? ui.saving : ui.save}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
