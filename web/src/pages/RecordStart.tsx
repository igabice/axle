import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../api';
import { useAuth } from '../auth';
import { useCreateRecord } from '../hooks/useRecords';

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
  const { open: openSheet } = useCreateRecord();

  const canRecord = can('sheets.open');

  async function open() {
    setBusy(true);
    setError(null);
    try {
      const session = await openSheet({ sessionDate, shift, wheelsetSize });
      navigate(`/record/${session.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not open a sheet.');
    } finally {
      setBusy(false);
    }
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

      {error && (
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
          <button type="button" className="button primary" onClick={() => void open()} disabled={busy}>
            {busy ? 'Opening…' : 'Open sheet'}
          </button>
        </div>
      </section>
    </div>
  );
}
