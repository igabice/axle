import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api';
import { useAuth } from '../../auth';
import PassFail from '../../components/PassFail';
import VoidSheetDialog from '../../components/VoidSheetDialog';
import { formatAge, formatDate, isStaleOpen, verdictLabel } from '../../format';
import type { RecordState } from './RecordPage';
import type { DueSet, ScanPreviousSheet, Unit } from '../../types';

interface QuickForm {
  /** The serial typed in the dialog, before the scan. */
  serial: string;
  /** One pass/fail per summarised characteristic. */
  checks: Record<number, boolean>;
  /** Optional note for this axle. */
  comment: string;
}

export default function RecordSheet({ state }: { state: RecordState }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, can } = useAuth();
  const canVoid = can('sheets.void');

  const {
    record,
    error,
    setError,
    reload,
    scan: scanSerial,
    saveReadings,
    submit: submitRecord,
    voidSheet,
  } = state;
  const [submitting, setSubmitting] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [slotHint, setSlotHint] = useState<string | null>(null);
  const [quick, setQuick] = useState<{ column: number; position: number } | null>(null);
  const [quickDue, setQuickDue] = useState<DueSet | null>(null);
  const [quickUnitId, setQuickUnitId] = useState<string | null>(null);
  const [quickPrevious, setQuickPrevious] = useState<{
    count: number;
    sheets: ScanPreviousSheet[];
  }>({ count: 0, sheets: [] });
  const [quickError, setQuickError] = useState<string | null>(null);
  const [quickBusy, setQuickBusy] = useState(false);

  const quickForm = useForm<QuickForm>({
    defaultValues: { serial: '', checks: {}, comment: '' },
  });
  const quickValues = quickForm.watch();
  const quickChecks = quickValues.checks ?? {};

  // The click that opens the dialog also focuses the cell, so the serial field
  // is focused after that settles rather than relying on autoFocus.
  useEffect(() => {
    if (!quick) return;
    const timer = window.setTimeout(() => quickForm.setFocus('serial'), 0);
    return () => window.clearTimeout(timer);
  }, [quick, quickForm]);

  function editUnit(unit: Unit) {
    if (!unit.due) {
      setError('This unit has no due snapshot, so it cannot be edited here.');
      return;
    }
    setError(null);
    navigate(`/records/${id}/axle/${unit.id}`);
  }

  async function submitSheet() {
    if (!id) return;
    setSubmitting(true);
    setError(null);
    try {
      await submitRecord();
      // Reloading flips the page to the record view, now that the sheet is closed.
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit this sheet.');
    } finally {
      setSubmitting(false);
    }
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
  const ownOpen =
    session.status === 'open' && session.openedBy !== null && session.openedBy === user?.id;
  const canDiscard =
    canVoid || (ownOpen && (can('sheets.open') || can('sheets.enter')));
  const columns = template.sampling.columns || 3;
  const lotSize = template.sampling.lotSize || 10;
  const total = columns * lotSize;
  const byPosition = new Map(units.map((unit) => [`${unit.column}-${unit.position}`, unit]));
  const rejects = units.filter((unit) => unit.verdict === 'rej').length;
  const nextSlot =
    units.length >= total
      ? null
      : { column: Math.floor(units.length / lotSize) + 1, position: (units.length % lotSize) + 1 };
  const undecidedUnits = units.filter((unit) => !unit.verdict);
  const undecided = undecidedUnits.length;

  function closeQuick() {
    setQuick(null);
    quickForm.reset();
    setQuickDue(null);
    setQuickUnitId(null);
    setQuickPrevious({ count: 0, sheets: [] });
    setQuickError(null);
  }

  /**
   * A click on an empty cell. Recording is in order, so only the next free slot
   * starts an entry; the sheet is the picture, the position is the order.
   */
  function openSlot(column: number, position: number) {
    if (!nextSlot) {
      setSlotHint('This sheet is full. Submit it and open a new one.');
      return;
    }
    if (nextSlot.column !== column || nextSlot.position !== position) {
      setSlotHint(
        `This sheet records in order. Group ${nextSlot.column}, axle ${nextSlot.position} is next.`,
      );
      return;
    }
    setSlotHint(null);
    setError(null);

    // The first axle needs all eleven characteristics, so it gets its own page.
    if (nextSlot.position === 1) {
      closeQuick();
      navigate(`/records/${id}/axle`);
      return;
    }

    quickForm.reset();
    setQuickDue(null);
    setQuickUnitId(null);
    setQuickPrevious({ count: 0, sheets: [] });
    setQuickError(null);
    setQuick({ column, position });
  }

  const scanQuick = quickForm.handleSubmit(
    async (values) => {
      if (!id || !quick) return;
      const value = values.serial.trim();
      if (!value) {
        setQuickError('Enter the serial number.');
        return;
      }
      setQuickBusy(true);
      setQuickError(null);
      try {
        const scanned = await scanSerial(value);
        await reload();
        if (scanned.unit.role !== 'follower') {
          // The slot moved (another operator recorded first): let the panel handle it.
          closeQuick();
          setSlotHint(
            `Group ${scanned.unit.column}, axle ${scanned.unit.position} is a full check. Open it on the sheet.`,
          );
          return;
        }
        setQuickUnitId(scanned.unit.id);
        setQuickPrevious({
          count: scanned.previousRecords,
          sheets: scanned.previousSheets ?? [],
        });
        setQuickDue(scanned.due);
      } catch (err) {
        setQuickError(err instanceof ApiError ? err.message : 'Could not record this axle.');
      } finally {
        setQuickBusy(false);
      }
    },
    () => setQuickError('Enter the serial number.'),
  );

  async function verdictQuick(summary: 'acc' | 'rej') {
    if (!id || !quickUnitId || !quickDue) return;
    setQuickBusy(true);
    setQuickError(null);
    try {
      await saveReadings(quickUnitId, {
        readings: [],
        checks: quickDue.characteristics.map((characteristic) => ({
          characteristicNo: characteristic.no,
          passed: quickForm.getValues('checks')[characteristic.no] ?? true,
        })),
        verdict: summary,
        comment: (quickForm.getValues('comment') ?? '').trim(),
      });
      closeQuick();
      await reload();
    } catch (err) {
      setQuickError(err instanceof ApiError ? err.message : 'Could not save this axle.');
    } finally {
      setQuickBusy(false);
    }
  }

  const quickFailed = Object.values(quickChecks).some((passed) => passed === false);

  return (
    <div className="page record-page">
      <div className="record-toolbar">
        <Link to="/queue" className="back-link">
          ← Review queue
        </Link>
        <div className="toolbar-actions">
          {canDiscard && (
            <button
              type="button"
              className="button small"
              onClick={() => setDiscarding(true)}
              title="Void this sheet and keep it with the status void"
            >
              Discard sheet
            </button>
          )}
          <span className={`pill ${session.status}`}>{session.status}</span>
          <div className="submit-box">
            <button
              type="button"
              className="button primary"
              onClick={() => void submitSheet()}
              disabled={submitting || units.length === 0 || undecided > 0}
              title={
                units.length === 0
                  ? 'Record an axle first'
                  : undecided > 0
                    ? `${undecided} axle(s) still need a verdict`
                    : 'Close the sheet and send it for review'
              }
            >
              {submitting ? 'Submitting…' : 'Submit sheet'}
            </button>
            <p
              className={`hint small submit-note ${units.length === 0 || undecided > 0 ? 'warn' : ''}`}
              role="status"
            >
              {units.length === 0
                ? 'Record an axle first. Each recorded axle needs a verdict (ACC or REJ) before you submit.'
                : undecided > 0
                  ? `Each recorded axle needs a verdict (ACC or REJ) before you submit. Still needed: ${undecidedUnits
                      .map((unit) => unit.serial ?? '—')
                      .join(', ')}.`
                  : 'Submit closes the sheet. Each recorded axle has a verdict.'}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {isStaleOpen(session.startedAt) && (
        <div className="warn-box" role="status">
          <strong>This sheet has been open for {formatAge(session.startedAt)}.</strong>
          <p>Submit it if the work is done, or discard it if it was opened by mistake.</p>
        </div>
      )}

      <article className="sheet">
        <header className="sheet-head">
          <div className="sheet-doc">
            <div className="doc-number">{template.document.number}</div>
            <dl className="doc-meta">
              <div>
                <dt>Rev</dt>
                <dd className="mono">{template.document.revision}</dd>
              </div>
              <div>
                <dt>Ref</dt>
                <dd className="mono">{template.document.reference ?? '—'}</dd>
              </div>
              <div>
                <dt>Page</dt>
                <dd className="mono">1 of {template.document.pages ?? 2}</dd>
              </div>
            </dl>
          </div>
          <div className="sheet-title">
            <h1>{template.title}</h1>
            <p className="doc-control">{template.document.controlNote}</p>
          </div>
        </header>

        <section className="sheet-fields" aria-label="Sheet header fields">
          <SheetField label="Date" value={formatDate(session.sessionDate)} />
          <SheetField
            label="Shift"
            value={session.shift ? session.shift.charAt(0).toUpperCase() + session.shift.slice(1) : '—'}
          />
          <SheetField label="Operator initial" value={session.operatorInitial} mono />
          <SheetField
            label="Wheelset size"
            value={
              session.wheelsetSize === 'R'
                ? 'R — Regular'
                : session.wheelsetSize === 'OS'
                  ? 'OS — Oversize'
                  : '—'
            }
          />
          <SheetField label="Axles recorded" value={`${units.length} of ${total}`} />
          <SheetField
            label="Rejects"
            value={String(rejects)}
            tone={rejects > 0 ? 'rej' : undefined}
          />
        </section>

        <section className="sheet-groups" aria-label="Groups of ten axles">
          {Array.from({ length: columns }, (_, index) => index + 1).map((column) => {
            const fullCheck = units.find(
              (unit) => unit.column === column && unit.role === 'full_check',
            );
            return (
              <div className="group" key={column}>
                <div className="group-head">
                  <span className="group-title">Group {column}</span>
                  <span className="group-sub">
                    {fullCheck?.serial ? `FC ${fullCheck.serial}` : `axles ${(column - 1) * lotSize + 1}–${column * lotSize}`}
                  </span>
                </div>

                <div className="group-rows">
                  {Array.from({ length: lotSize }, (_, index) => index + 1).map((position) => {
                    const unit = byPosition.get(`${column}-${position}`);
                    const isFull = unit?.role === 'full_check';
                    const isNext =
                      !unit && nextSlot?.column === column && nextSlot?.position === position;
                    const classes = [
                      'unit-row',
                      isFull ? 'is-full' : '',
                      unit?.verdict === 'rej' ? 'is-rej' : '',
                      unit ? '' : 'is-empty',
                      isNext ? 'is-next' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');

                    return (
                      <button
                        key={position}
                        type="button"
                        className={classes}
                        onClick={() => {
                          if (unit) {
                            editUnit(unit);
                            return;
                          }
                          openSlot(column, position);
                        }}
                        title={
                          unit
                            ? 'Open this axle for review or correction'
                            : isNext
                              ? position === 1
                                ? 'Record the full check for this axle'
                                : 'Record this axle'
                              : 'Record the next axle first'
                        }
                      >
                        <span className="unit-pos">{position}</span>
                        <span className="unit-serial">{unit?.serial ?? '—'}</span>
                        <span className={`verdict-tag ${unit?.verdict ?? 'none'}`}>
                          {unit ? (unit.verdict ? verdictLabel(unit.verdict) : 'pending') : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>

        {slotHint ? (
          <p className="hint small warn sheet-hint" role="status">
            {slotHint}
          </p>
        ) : (
          <p className="hint small sheet-hint">
            Click the slot marked next to record the axle. The first axle of a group opens its own
            page; the other nine use a quick dialog.
          </p>
        )}
      </article>

      {discarding && (
        <VoidSheetDialog
          title="Discard this open sheet?"
          onClose={() => setDiscarding(false)}
          onVoid={async (reason) => {
            await voidSheet(reason);
            setDiscarding(false);
          }}
        />
      )}

      {quick && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !quickBusy) closeQuick();
          }}
        >
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="quick-title">
            <div>
              <h2 id="quick-title" className="dialog-title">
                Group {quick.column} · axle {quick.position} of {lotSize}
              </h2>
              <p className="hint small">
                {quickDue ? 'One summary verdict per axle.' : 'Serial number, then one summary verdict.'}
              </p>
            </div>

            {!quickDue ? (
              <form onSubmit={(event) => void scanQuick(event)}>
                <label className="field">
                  <span>Serial number</span>
                  <Controller
                    control={quickForm.control}
                    name="serial"
                    rules={{ required: true }}
                    render={({ field }) => (
                      <input
                        ref={field.ref}
                        value={field.value}
                        onBlur={field.onBlur}
                        onChange={(event) => field.onChange(event.target.value.toUpperCase())}
                        placeholder="AX-0001"
                        autoComplete="off"
                        spellCheck={false}
                      />
                    )}
                  />
                </label>
                <div className="dialog-actions">
                  <button
                    type="button"
                    className="button"
                    onClick={closeQuick}
                    disabled={quickBusy}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="button primary" disabled={quickBusy}>
                    {quickBusy ? 'Checking…' : 'Continue'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="dialog-checks">
                <div className="dialog-serial mono">{quickValues.serial}</div>
                {quickPrevious.count > 0 && (
                  <div className="warn-box" role="status">
                    <strong>
                      Repeat serial — seen on {quickPrevious.count} other sheet(s).
                    </strong>
                    {quickPrevious.sheets.length > 0 && (
                      <ul className="warn-list">
                        {quickPrevious.sheets.map((sheet) => (
                          <li key={sheet.unitId}>
                            {formatDate(sheet.sessionDate)} ·{' '}
                            {sheet.shift ? `${sheet.shift} shift` : 'shift —'} · {sheet.status}
                            {sheet.openedBy ? ` · opened by ${sheet.openedBy}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                    <p>Check the earlier sheet before you record this axle again.</p>
                  </div>
                )}
                {quickDue.characteristics.map((characteristic) => (
                  <div className="check-row" key={characteristic.no}>
                    <span className="hint small">
                      {characteristic.no}. {characteristic.label}
                    </span>
                    <PassFail
                      value={quickChecks[characteristic.no] ?? true}
                      onChange={(passed) =>
                        quickForm.setValue('checks', {
                          ...quickChecks,
                          [characteristic.no]: passed,
                        })
                      }
                    />
                  </div>
                ))}
                <label className="field comment-field">
                  <span>Comment (optional)</span>
                  <Controller
                    control={quickForm.control}
                    name="comment"
                    render={({ field }) => (
                      <textarea
                        ref={field.ref}
                        name={field.name}
                        value={typeof field.value === 'string' ? field.value : ''}
                        onBlur={field.onBlur}
                        onChange={field.onChange}
                        rows={3}
                        maxLength={500}
                        placeholder="Add a comment for this axle"
                      />
                    )}
                  />
                </label>
                <p className="hint small">
                  ACC accepts the axle as within summarised accuracy. REJ sends it to quarantine.
                </p>
                <div className="dialog-actions">
                  <button
                    type="button"
                    className="button"
                    onClick={closeQuick}
                    disabled={quickBusy}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="button danger"
                    onClick={() => void verdictQuick('rej')}
                    disabled={quickBusy}
                  >
                    REJ
                  </button>
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => void verdictQuick('acc')}
                    disabled={quickBusy || quickFailed}
                    title={quickFailed ? 'A failed check cannot be accepted' : undefined}
                  >
                    ACC
                  </button>
                </div>
              </div>
            )}

            {quickError && (
              <p className="error" role="alert">
                {quickError}
              </p>
            )}
          </div>
        </div>
      )}

      <p className="hint small">
        Readings are judged by the server against the limits recorded with them, so a later
        tolerance change cannot rewrite this sheet.
      </p>
    </div>
  );
}

function SheetField({
  label,
  value,
  mono,
  tone,
}: {
  label: string;
  value: string;
  mono?: boolean;
  tone?: 'rej';
}) {
  return (
    <div className="sheet-field">
      <div className="sheet-field-label">{label}</div>
      <div className={`sheet-field-value ${mono ? 'mono' : ''} ${tone === 'rej' ? 'is-rej' : ''}`}>
        {value}
      </div>
    </div>
  );
}

