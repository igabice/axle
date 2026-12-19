import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, downloadRecordPdf } from '../../api';
import { useAuth } from '../../auth';
import ConfirmNoteDialog from '../../components/ConfirmNoteDialog';
import VoidSheetDialog from '../../components/VoidSheetDialog';
import { useAudit } from '../../hooks/useRecord';
import type { RecordState } from './RecordPage';
import {
  formatDate,
  formatDateTime,
  formatNumber,
  humanise,
  toleranceLabel,
  verdictLabel,
} from '../../format';
import type { AuditEvent, DueCharacteristic, Reading, Signature, Unit } from '../../types';

export default function RecordView({ state }: { state: RecordState }) {
  const { id } = useParams<{ id: string }>();
  const { user, can } = useAuth();

  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<'reviewed' | 'approved' | null>(null);
  const [signDialog, setSignDialog] = useState<'reviewed' | 'approved' | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);

  const canAudit = can('audit.read');
  const canSign = can('sheets.sign');
  const canExport = can('records.export');
  const canVoid = can('sheets.void');

  const { record, sign: signRecord, voidSheet } = state;
  const { events: audit, reload: reloadAudit } = useAudit(id, canAudit);

  async function exportPdf() {
    if (!id) return;
    setExporting(true);
    setExportError(null);
    try {
      await downloadRecordPdf(id);
    } catch (err) {
      setExportError(err instanceof ApiError ? err.message : 'The export failed.');
    } finally {
      setExporting(false);
    }
  }

  async function sign(meaning: 'reviewed' | 'approved', comment?: string) {
    setBusy(meaning);
    try {
      await signRecord(meaning, comment);
      await reloadAudit();
    } finally {
      setBusy(null);
    }
  }

  if (!record) {
    return (
      <div className="page">
        <p className="hint">Loading record…</p>
      </div>
    );
  }

  const { session, template, units, signatures } = record;
  const ownOpen =
    session.status === 'open' && session.openedBy !== null && session.openedBy === user?.id;
  const canDiscardOwn = ownOpen && (can('sheets.open') || can('sheets.enter'));
  const columns = template.sampling.columns || 3;
  const lotSize = template.sampling.lotSize || 10;
  const byPosition = new Map(units.map((unit) => [`${unit.column}-${unit.position}`, unit]));
  const selectedUnit = units.find((unit) => unit.id === selected) ?? null;
  const rejects = units.filter((unit) => unit.verdict === 'rej').length;

  return (
    <div className="page record-page">
      <div className="record-toolbar">
        <Link to="/queue" className="back-link">
          ← Review queue
        </Link>
        <div className="toolbar-actions">
          <button
            type="button"
            className="button small"
            disabled={!canExport || exporting || session.status === 'open'}
            onClick={() => void exportPdf()}
          >
            {exporting ? 'Preparing PDF…' : 'Export PDF'}
          </button>
          <span className={`pill ${session.status}`}>{session.status}</span>
        </div>
      </div>

      {exportError && (
        <p className="error" role="alert">
          {exportError}
        </p>
      )}

      <div className="record-layout">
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
            <Field label="Date" value={formatDate(session.sessionDate)} />
            <Field
              label="Shift"
              value={session.shift ? session.shift.charAt(0).toUpperCase() + session.shift.slice(1) : '—'}
            />
            <Field label="Operator initial" value={session.operatorInitial} mono />
            <Field
              label="Wheelset size"
              value={
                session.wheelsetSize === 'R'
                  ? 'R — Regular'
                  : session.wheelsetSize === 'OS'
                    ? 'OS — Oversize'
                    : '—'
              }
            />
            <Field label="Axles recorded" value={`${units.length} of ${columns * lotSize}`} />
            <Field
              label="Rejects"
              value={String(rejects)}
              tone={rejects > 0 ? 'rej' : undefined}
            />
          </section>

          <section className="sheet-groups" aria-label="Groups of ten axles">
            {Array.from({ length: columns }, (_, index) => index + 1).map((column) => (
              <div className="group" key={column}>
                <div className="group-head">
                  <span className="group-title">Group {column}</span>
                  <span className="group-sub">
                    axles {(column - 1) * lotSize + 1}–{column * lotSize}
                  </span>
                </div>

                <div className="group-rows">
                  {Array.from({ length: lotSize }, (_, index) => index + 1).map((position) => {
                    const unit = byPosition.get(`${column}-${position}`);
                    const isFull = unit?.role === 'full_check';
                    const classes = [
                      'unit-row',
                      isFull ? 'is-full' : '',
                      unit?.verdict === 'rej' ? 'is-rej' : '',
                      unit ? '' : 'is-empty',
                      selected === unit?.id ? 'is-selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');

                    return (
                      <button
                        key={position}
                        type="button"
                        className={classes}
                        disabled={!unit}
                        onClick={() => unit && setSelected(unit.id === selected ? null : unit.id)}
                      >
                        <span className="unit-pos">{position}</span>
                        <span className="unit-serial">{unit?.serial ?? '—'}</span>
                        <span className={`verdict-tag ${unit?.verdict ?? 'none'}`}>
                          {unit ? verdictLabel(unit.verdict) : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>

          {selectedUnit ? (
            <UnitDetail unit={selectedUnit} />
          ) : (
            <p className="hint sheet-hint">
              Select an axle to see its readings. Position 1 of each group is measured in full; positions
              2–10 are recorded on the verso with a single verdict.
            </p>
          )}

          <footer className="sheet-notes">
            <div className="notes-title">Notes on this form</div>
            <ul>
              {template.globalNotes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            <p className="doc-hash">
              Record hash <span className="mono">{session.recordHash ?? 'not hashed'}</span>
            </p>
            <p className="doc-hash">
              Signed copies export as PDF/A: {template.document.number} rev{' '}
              {template.document.revision}, both pages, with the record id, revision, signature
              block and hash.
            </p>
          </footer>
        </article>

        <aside className="record-side">
          <section className="panel">
            <h2>Sign-off</h2>

            {session.status === 'signed' && (
              <p className="hint">Approved and closed. The record cannot change now.</p>
            )}
            {session.status === 'void' && <p className="hint">This sheet was voided.</p>}
            {session.status === 'open' && (
              <p className="hint">The operator has not submitted this sheet yet.</p>
            )}
            {session.status === 'submitted' && (
              <p className="hint">Review the readings, then mark the sheet reviewed or approve it.</p>
            )}

            <div className="panel-actions">
              <button
                type="button"
                className="button"
                disabled={!canSign || busy !== null || session.status !== 'submitted'}
                onClick={() => setSignDialog('reviewed')}
              >
                {busy === 'reviewed' ? 'Saving…' : 'Mark reviewed'}
              </button>
              <button
                type="button"
                className="button primary"
                disabled={!canSign || busy !== null || session.status !== 'submitted'}
                onClick={() => setSignDialog('approved')}
              >
                {busy === 'approved' ? 'Approving…' : 'Approve'}
              </button>
            </div>

            {!canSign && <p className="hint">Your role cannot sign quality records.</p>}

            {(canVoid || canDiscardOwn) &&
              (session.status === 'open' || session.status === 'submitted') && (
              <div className="panel-actions panel-actions-void">
                <button
                  type="button"
                  className="button small"
                  onClick={() => setVoiding(true)}
                  title={
                    session.status === 'open'
                      ? 'Discard this open sheet and keep it with the status void'
                      : 'Void this sheet and keep it with the status void'
                  }
                >
                  {session.status === 'open' ? 'Discard sheet' : 'Void sheet'}
                </button>
                <p className="hint small">
                  {session.status === 'open'
                    ? 'Discard an open sheet started by mistake, with a reason.'
                    : 'Withdraw a submitted sheet that should not count, with a reason.'}
                </p>
              </div>
            )}
          </section>

          <SignatureTrail signatures={signatures} />

          {canAudit && audit && <AuditTrail events={audit} />}
        </aside>
      </div>

      {signDialog && (
        <ConfirmNoteDialog
          title={signDialog === 'approved' ? 'Approve this sheet?' : 'Mark this sheet reviewed?'}
          message={
            signDialog === 'approved'
              ? 'The sheet is approved and closed. It cannot change after this. Add a comment to explain your approval.'
              : 'Your signature stores your name, role, time and hash. Add a comment to explain your review.'
          }
          confirmLabel={signDialog === 'approved' ? 'Approve' : 'Mark reviewed'}
          busyLabel="Saving…"
          noteLabel={signDialog === 'approved' ? 'Approver comment (optional)' : 'Reviewer comment (optional)'}
          notePlaceholder="Optional note for the record…"
          onClose={() => setSignDialog(null)}
          onConfirm={async (comment) => {
            await sign(signDialog, comment || undefined);
            setSignDialog(null);
          }}
        />
      )}

      {voiding && (
        <VoidSheetDialog
          title={session.status === 'open' ? 'Discard this open sheet?' : 'Void this sheet?'}
          onClose={() => setVoiding(false)}
          onVoid={async (reason) => {
            await voidSheet(reason);
            await reloadAudit();
            setVoiding(false);
          }}
        />
      )}
    </div>
  );
}

function Field({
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

function UnitDetail({ unit }: { unit: Unit }) {
  const characteristics = unit.due?.characteristics ?? [];
  const byCharacteristic = new Map<number, Reading[]>();
  for (const reading of unit.readings) {
    const list = byCharacteristic.get(reading.characteristicNo) ?? [];
    list.push(reading);
    byCharacteristic.set(reading.characteristicNo, list);
  }

  return (
    <section className="unit-detail" aria-label={`Axle ${unit.serial}`}>
      <header className="unit-detail-head">
        <div>
          <h2>
            Axle <span className="mono">{unit.serial}</span>
          </h2>
          <p className="hint">
            Group {unit.column}, position {unit.position} ·{' '}
            {unit.role === 'full_check' ? 'Full check — front page' : 'Follower — verso'}
          </p>
        </div>
        <span className={`verdict-tag ${unit.verdict ?? 'none'}`}>{verdictLabel(unit.verdict)}</span>
      </header>

      {unit.due?.notes && unit.due.notes.length > 0 && (
        <ul className="unit-notes">
          {unit.due.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <div className="unit-comment">
        <div className="hint small">Comment</div>
        <p>{unit.comment?.trim() ? unit.comment : '—'}</p>
      </div>

      {characteristics.length === 0 ? (
        <p className="hint">No characteristic definition is stored on this unit.</p>
      ) : (
        <div className="characteristics">
          {characteristics.map((characteristic) => {
            const readings = byCharacteristic.get(characteristic.no) ?? [];
            return (
              <div className="characteristic" key={characteristic.no}>
                <div className="characteristic-head">
                  <span className="char-no mono">
                    {String(characteristic.no).padStart(2, '0')}
                  </span>
                  <span className="char-label">{characteristic.label}</span>
                  <span className="char-instrument">{characteristic.instrument ?? '—'}</span>
                </div>

                {readings.length === 0 ? (
                  <p className="hint small">Not recorded.</p>
                ) : (
                  <table className="readings">
                    <thead>
                      <tr>
                        <th>End</th>
                        <th>Measure</th>
                        <th className="num">Reading</th>
                        <th className="num">Tolerance</th>
                        <th>Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {readings.map((reading) => (
                        <ReadingRow
                          key={reading.id}
                          reading={reading}
                          characteristic={characteristic}
                        />
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function ReadingRow({
  reading,
  characteristic,
}: {
  reading: Reading;
  characteristic: DueCharacteristic;
}) {
  const measure = characteristic.measures.find((item) => item.measureId === reading.measureId);
  const indexLabel = measure?.readings?.length
    ? measure.readings[reading.readingIndex - 1]
    : null;
  const decimals = reading.limits?.decimals ?? measure?.decimals ?? 3;
  const value =
    reading.value !== null ? formatNumber(reading.value, decimals) : (reading.textValue ?? '—');
  const result =
    reading.passed === true ? 'Pass' : reading.passed === false ? 'Fail' : '—';

  return (
    <tr className={reading.passed === false ? 'is-fail' : undefined}>
      <td className="mono">{reading.endSide}</td>
      <td className="measure-cell">
        <span>{humanise(reading.measureId)}</span>
        {indexLabel && <span className="index-chip">{indexLabel}</span>}
      </td>
      <td className="num mono">{value}</td>
      <td className="num mono muted">{toleranceLabel(reading.limits)}</td>
      <td className={`result ${reading.passed === true ? 'ok' : reading.passed === false ? 'bad' : ''}`}>
        {result}
      </td>
    </tr>
  );
}

function SignatureTrail({ signatures }: { signatures: Signature[] }) {
  return (
    <section className="panel">
      <h2>Signature trail</h2>
      {signatures.length === 0 ? (
        <p className="hint">No signatures yet.</p>
      ) : (
        <ul className="signatures">
          {signatures.map((signature) => (
            <li key={signature.id}>
              <div className="sig-line">
                <span className="sig-meaning">{signature.meaning}</span>
                <span className="muted small">{formatDateTime(signature.signed_at)}</span>
              </div>
              <div>{signature.signer_name}</div>
              <div className="mono small muted">
                {signature.role} · {signature.method}
                {signature.record_hash ? ` · ${signature.record_hash.slice(0, 12)}` : ''}
              </div>
              {signature.comment && <p className="hint small sig-comment">{signature.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AuditTrail({ events }: { events: AuditEvent[] }) {
  return (
    <section className="panel">
      <h2>Audit trail</h2>
      <ul className="audit">
        {events.map((event) => (
          <li key={event.id}>
            <span className="mono small">{formatDateTime(event.occurred_at)}</span>
            <span className="audit-action">{event.action}</span>
            <span className="muted small">{event.actor ?? '—'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
