import { useState } from 'react';
import { ApiError } from '../api';

/**
 * Asks for the reason of a void, then calls onVoid. The sheet is kept with
 * the status void, and the reason goes into the audit trail.
 */
export default function VoidSheetDialog({
  title,
  onClose,
  onVoid,
}: {
  title: string;
  onClose: () => void;
  onVoid: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('Give a reason for the void.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onVoid(trimmed);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not void this sheet.');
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
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="void-title">
        <div>
          <h2 id="void-title" className="dialog-title">
            {title}
          </h2>
          <p className="hint small">
            The sheet stays in the records with the status void, and the reason goes into the audit
            trail. This cannot be undone.
          </p>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label className="field">
            <span>Reason</span>
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Wrong date, opened by mistake, …"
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
            <button type="submit" className="button danger" disabled={busy || !reason.trim()}>
              {busy ? 'Voiding…' : 'Void sheet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
