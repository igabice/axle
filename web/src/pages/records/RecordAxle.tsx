import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api';
import { useAuth } from '../../auth';
import EntryPanel, { activeFromUnit, type ActiveEntry } from '../../components/EntryPanel';
import { useRecord } from '../../hooks/useRecord';
import { emptyEntry, entryFromUnit, type EntryForm } from '../../record/payload';

/**
 * One axle on its own page. The sheet sends the first axle of a group here so
 * the eleven characteristics get the whole screen; the other nine use the quick
 * dialog beside the sheet. A saved axle returns to the sheet.
 */
export default function RecordAxle() {
  const { id, unitId } = useParams<{ id: string; unitId?: string }>();
  const navigate = useNavigate();
  const { can } = useAuth();

  const {
    record,
    error,
    setError,
    reload,
    scan: scanSerial,
    saveReadings,
  } = useRecord(id, 'Could not load this sheet.');

  const [active, setActive] = useState<ActiveEntry | null>(null);
  const [seed, setSeed] = useState<EntryForm>(() => emptyEntry());
  const [busy, setBusy] = useState(false);

  const serialForm = useForm<{ serial: string }>({ defaultValues: { serial: '' } });
  const canRecord = can('sheets.enter');
  const backToSheet = () => navigate(`/records/${id}`);

  // An axle opened from the sheet fills the form from what is already stored.
  useEffect(() => {
    if (!record || !unitId || active?.unit.id === unitId) return;
    const unit = record.units.find((candidate) => candidate.id === unitId);
    if (!unit) {
      setError('This axle is not on this sheet.');
      return;
    }
    if (!unit.due) {
      setError('This unit has no due snapshot, so it cannot be edited here.');
      return;
    }
    setSeed(entryFromUnit(unit));
    setActive(activeFromUnit(unit, unit.due));
  }, [record, unitId, active, setError]);

  const serialSubmit = serialForm.handleSubmit(async (values) => {
    if (!id) return;
    const value = values.serial.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      const scanned = await scanSerial(value);
      serialForm.reset({ serial: '' });
      setSeed(emptyEntry());
      setActive(
        activeFromUnit(
          scanned.unit,
          scanned.due,
          scanned.previousRecords,
          scanned.previousSheets ?? [],
        ),
      );
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record this axle.');
    } finally {
      setBusy(false);
    }
  });

  async function entrySaved() {
    await reload();
  }

  if (!canRecord) {
    return (
      <div className="page">
        <p className="error" role="alert">
          Recording needs an operator or supervisor login. Quality, audit and admin logins can
          review, sign and export, but not record.
        </p>
        <Link to="/queue" className="row-link">
          Back to the review queue
        </Link>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="page">
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : (
          <p className="hint">Loading sheet…</p>
        )}
      </div>
    );
  }

  const { session, template, units } = record;
  const columns = template.sampling.columns || 3;
  const lotSize = template.sampling.lotSize || 10;
  const total = columns * lotSize;
  const nextSlot =
    units.length >= total
      ? null
      : { column: Math.floor(units.length / lotSize) + 1, position: (units.length % lotSize) + 1 };

  const header = (
    <div className="record-toolbar">
      <Link to={`/records/${id}`} className="back-link">
        ← Back to the sheet
      </Link>
      <span className={`pill ${session.status}`}>{session.status}</span>
    </div>
  );

  if (session.status !== 'open') {
    return (
      <div className="page record-page">
        {header}
        <p className="error" role="alert">
          This sheet is {session.status}. It can no longer be edited; open its record to review,
          sign or export it.
        </p>
        <Link to={`/records/${session.id}`} className="row-link">
          View the record
        </Link>
      </div>
    );
  }

  if (!unitId && !nextSlot) {
    return (
      <div className="page record-page">
        {header}
        <p className="error" role="alert">
          This sheet is full. Submit it and open a new one.
        </p>
        <Link to={`/records/${session.id}`} className="row-link">
          View the record
        </Link>
      </div>
    );
  }

  return (
    <div className="page record-page">
      {header}

      <header className="page-head">
        <div>
          <h1>Record an axle</h1>
          <p className="subtitle">
            {nextSlot && !unitId
              ? `Group ${nextSlot.column}, axle ${nextSlot.position} of ${lotSize}. Scan the serial, then record every characteristic due for this axle.`
              : 'Correct the readings stored for this axle. The server judges them against the limits recorded with them.'}
          </p>
        </div>
        <span className="hint small">
          {units.length} of {total} recorded
        </span>
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <section className="entry" aria-label="Record an axle">
        <div className="entry-head">
          <p className="hint small">
            {active
              ? 'Save readings to store them and return to the sheet.'
              : `Next free slot: group ${nextSlot?.column ?? '—'}, axle ${nextSlot?.position ?? '—'} of ${lotSize}.`}
          </p>
        </div>

        {!active && (
          <>
            <form
              className="serial-row"
              onSubmit={(event) => {
                event.preventDefault();
                void serialSubmit(event);
              }}
            >
              <label className="field">
                <span>Serial number</span>
                <Controller
                  control={serialForm.control}
                  name="serial"
                  render={({ field }) => (
                    <input
                      ref={field.ref}
                      className="serial-input"
                      value={field.value}
                      onBlur={field.onBlur}
                      onChange={(event) => field.onChange(event.target.value.toUpperCase())}
                      placeholder="AX-0001"
                      autoComplete="off"
                      spellCheck={false}
                      autoFocus
                    />
                  )}
                />
              </label>
              <button type="submit" className="button primary" disabled={busy}>
                {busy ? 'Checking…' : 'Record axle'}
              </button>
            </form>
            <p className="hint small">
              Scan the barcode or type the serial and press Enter. A serial already on this sheet is
              refused, and earlier records for the same axle are reported.
            </p>
          </>
        )}

        {active && (
          <EntryPanel
            active={active}
            lotSize={lotSize}
            initial={seed}
            saveReadings={saveReadings}
            onSaved={entrySaved}
            onClose={backToSheet}
          />
        )}
      </section>

      <p className="hint small">
        Readings are judged by the server against the limits recorded with them, so a later
        tolerance change cannot rewrite this sheet.
      </p>
    </div>
  );
}
