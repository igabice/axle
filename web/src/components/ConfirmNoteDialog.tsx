import { useState } from 'react';

/**
 * Asks the user to confirm an action and to add an optional note.
 * Calls onConfirm with the trimmed note. Errors from onConfirm show in the dialog.
 */
export default function ConfirmNoteDialog({
  title,
  message,
  confirmLabel,
  busyLabel,
  noteLabel = 'Comment (optional)',
  notePlaceholder,
  onClose,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  busyLabel?: string;
  noteLabel?: string;
  notePlaceholder?: string;
  onClose: () => void;
  onConfirm: (note: string) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(note.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The action failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-note-title">
        <div>
          <h2 id="confirm-note-title" className="dialog-title">
            {title}
          </h2>
          <p className="hint small">{message}</p>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label className="field">
            <span>{noteLabel}</span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={notePlaceholder}
              maxLength={500}
              autoFocus
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <button type="button" className="button" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="button primary" disabled={busy}>
              {busy ? (busyLabel ?? 'Saving…') : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
