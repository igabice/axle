import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../../api';
import { useAuth } from '../../auth';
import { formatDate, formatDateTime } from '../../format';
import { useCreateRecord, useShiftSheets } from '../../hooks/useRecords';
import type { SessionStatus } from '../../types';

function statusLabel(status: SessionStatus): string {
  if (status === 'open') return 'open (not submitted)';
  if (status === 'submitted') return 'awaiting review';
  if (status === 'signed') return 'signed off';
  return status;
}

function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Opening a sheet is the start of the unit of record: one sheet covers up to
 * three groups of ten axles, and the sheet-level fields decide the tolerances.
 */
export default function RecordStart() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [sessionDate, setSessionDate] = useState(today());
  const [shift, setShift] = useState('day');
  const [wheelsetSize, setWheelsetSize] = useState<'R' | 'OS'>('R');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const { open: openSheet } = useCreateRecord();
  const {
    sheets: existing,
    openSheet: ownOpenSheet,
    reload: reloadShiftSheets,
  } = useShiftSheets(sessionDate, shift);

  const canRecord = can('sheets.open');

  async function createSheet() {
    setBusy(true);
    setError(null);
    try {
      const session = await openSheet({ sessionDate, shift, wheelsetSize });
      navigate(`/records/${session.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not open a sheet.');
      // The 409 means the caller already has an open sheet; reload so the
      // warning and link match the API rule.
      reloadShiftSheets();
    } finally {
      setBusy(false);
    }
  }

  function requestOpen() {
    setError(null);
    if (existing.length > 0) {
      setConfirming(true);
      return;
    }
    void createSheet();
  }

  if (!canRecord) {
    return (
      <div className="page">
        <header className="page-head">
          <div>
            <h1>Record a sheet</h1>
          </div>
        </header>
        <p className="error" role="alert">
          Recording needs an operator or supervisor login. Quality, audit and admin logins can
          review, sign and export, but not record.
        </p>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Record a sheet</h1>
          <p className="subtitle">
            One sheet holds up to three groups of ten axles. Every tenth axle is measured in full;
            the other nine are recorded with the serial and one verdict.
          </p>
        </div>
      </header>

      {error && !confirming && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <section className="panel">
        <h2>Sheet header</h2>
        <div className="start-form">
          <label className="field">
            <span>Date</span>
            <input
              type="date"
              value={sessionDate}
              onChange={(event) => setSessionDate(event.target.value)}
            />
          </label>

          <label className="field">
            <span>Shift</span>
            <select value={shift} onChange={(event) => setShift(event.target.value)}>
              <option value="day">Day</option>
              <option value="afternoon">Afternoon</option>
            </select>
          </label>

          <label className="field">
            <span>Wheelset size</span>
            <select
              value={wheelsetSize}
              onChange={(event) => setWheelsetSize(event.target.value as 'R' | 'OS')}
            >
              <option value="R">R — Regular</option>
              <option value="OS">OS — Oversize</option>
            </select>
          </label>
        </div>

        <p className="hint" style={{ marginTop: 14 }}>
          Wheelset size sets the wheel seat diameter tolerance for characteristic 7. Part and
          drawing numbers come from the template. The operator initial is taken from your login.
        </p>

        <div className="entry-actions">
          <button
            type="button"
            className="button primary"
            onClick={requestOpen}
            disabled={busy || ownOpenSheet !== null}
          >
            {busy ? 'Opening…' : 'Open sheet'}
          </button>
        </div>
      </section>

      {ownOpenSheet && (
        <div className="warn-box" role="status">
          <strong>You already have an open sheet.</strong>
          <p>Submit or discard it before you open a new sheet.</p>
          <ul className="warn-list">
            <li>
              <Link to={`/records/${ownOpenSheet.id}`}>
                Open your sheet · {formatDate(ownOpenSheet.sessionDate)}
                {ownOpenSheet.shift ? `, ${ownOpenSheet.shift} shift` : ''} · started{' '}
                {formatDateTime(ownOpenSheet.startedAt)}
              </Link>
            </li>
          </ul>
        </div>
      )}

      {!ownOpenSheet && existing.length > 0 && (
        <div className="warn-box" role="status">
          <strong>
            {existing.length === 1
              ? 'A sheet already exists for this date and shift.'
              : `${existing.length} sheets already exist for this date and shift.`}
          </strong>
          <p>
            You can have only one open sheet at a time. Open the existing sheet first if it covers
            the same work.
          </p>
          <ul className="warn-list">
            {existing.map((sheet) => (
              <li key={sheet.id}>
                <Link to={`/records/${sheet.id}`}>{sheet.openedBy ?? 'Unknown opener'}</Link>
                {' · '}
                {statusLabel(sheet.status)} · started {formatDateTime(sheet.startedAt)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {confirming && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setConfirming(false);
          }}
        >
          <div
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="second-sheet-title"
          >
            <div>
              <h2 id="second-sheet-title" className="dialog-title">
                A sheet already exists for this date and shift
              </h2>
              <p className="hint small">
                {formatDate(sessionDate)}, {shift} shift already has{' '}
                {existing.length === 1 ? 'a sheet' : `${existing.length} sheets`}. You can have only
                one open sheet at a time. Open the existing sheet first if it covers the same work.
              </p>
            </div>
            <ul className="warn-list">
              {existing.map((sheet) => (
                <li key={sheet.id}>
                  <Link to={`/records/${sheet.id}`} onClick={() => setConfirming(false)}>
                    {sheet.openedBy ?? 'Unknown opener'}
                  </Link>
                  {' — '}
                  {statusLabel(sheet.status)}
                </li>
              ))}
            </ul>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="dialog-actions">
              <button
                type="button"
                className="button"
                onClick={() => setConfirming(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => void createSheet()}
                disabled={busy}
              >
                {busy ? 'Opening…' : 'Open sheet'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
