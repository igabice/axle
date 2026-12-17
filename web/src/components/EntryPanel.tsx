import { useEffect, useState } from 'react';
import { Controller, useForm, type FieldPath } from 'react-hook-form';
import { ApiError } from '../api';
import { formatDate, toleranceLabel } from '../format';
import { describeField, titleOf } from '../record/labels';
import { buildSaveBody, type EntryForm } from '../record/payload';
import { fieldKey, firstMeasureKey, indexesOf, parseValue } from '../record/reading';
import type { DueSet, ReadingsResult, ScanPreviousSheet } from '../types';
import PassFail from './PassFail';

/** The axle that is open for entry. */
export interface ActiveEntry {
  unit: {
    id: string;
    column: number;
    position: number;
    role: 'full_check' | 'follower';
    serial: string | null;
  };
  due: DueSet;
  previousRecords: number;
  previousSheets: ScanPreviousSheet[];
}

/**
 * The axle as the panel takes it. A unit from the sheet has no previous-record
 * count; a scan brings one.
 */
export function activeFromUnit(
  unit: {
    id: string;
    column: number;
    position: number;
    role: 'full_check' | 'follower';
    serial: string | null;
  },
  due: DueSet | null | undefined,
  previousRecords = 0,
  previousSheets: ScanPreviousSheet[] = [],
): ActiveEntry | null {
  if (!due) return null;
  return {
    unit: {
      id: unit.id,
      column: unit.column,
      position: unit.position,
      role: unit.role,
      serial: unit.serial,
    },
    due,
    previousRecords,
    previousSheets,
  };
}

const measureField = (key: string) => `measures.${key}` as FieldPath<EntryForm>;
const checkField = (no: number) => `checks.${no}` as FieldPath<EntryForm>;

export interface EntryPanelProps {
  active: ActiveEntry;
  lotSize: number;
  /** The values to fill the form with: empty for a scan, stored readings for an edit. */
  initial: EntryForm;
  saveReadings: (unitId: string, body: Record<string, unknown>) => Promise<ReadingsResult>;
  /** The page reloads the sheet and moves focus back to the serial field. */
  onSaved: (saved: ReadingsResult) => void | Promise<void>;
  /** The page closes the entry and moves focus back to the serial field. */
  onClose: () => void;
}

export default function EntryPanel({
  active,
  lotSize,
  initial,
  saveReadings,
  onSaved,
  onClose,
}: EntryPanelProps) {
  const { control, handleSubmit, reset, setValue, setFocus, watch } = useForm<EntryForm>({
    defaultValues: initial,
    mode: 'onChange',
  });
  const formValues = watch();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [result, setResult] = useState<ReadingsResult | null>(null);

  const firstFieldKey = firstMeasureKey(active.due);

  // A new or reopened entry starts empty in its first measurement.
  useEffect(() => {
    reset(initial);
    setResult(null);
    setSaveError(null);
  }, [initial, reset]);

  // A new or reopened entry starts in its first measurement.
  useEffect(() => {
    if (!firstFieldKey) return;
    const timer = window.setTimeout(() => setFocus(measureField(firstFieldKey)), 0);
    return () => window.clearTimeout(timer);
  }, [firstFieldKey, setFocus]);

  const onSubmit = handleSubmit(
    async (form) => {
      const body = buildSaveBody(active.due, form, active.unit.role);
      if (!body) {
        setSaveError('Record at least one value before saving.');
        return;
      }

      setSaving(true);
      setSaveError(null);
      try {
        const saved = await saveReadings(active.unit.id, body);
        setResult(saved);
        await onSaved(saved);
      } catch (err) {
        setSaveError(err instanceof ApiError ? err.message : 'Could not save these readings.');
      } finally {
        setSaving(false);
      }
    },
    (errors) => {
      const notNumbers = Object.keys(errors.measures ?? {}).map((key) =>
        describeField(key, active.due),
      );
      if (!notNumbers.length) return;
      setSaveError(
        `Not a number: ${notNumbers.slice(0, 3).join(', ')}${
          notNumbers.length > 3 ? ` and ${notNumbers.length - 3} more` : ''
        }. Type a number, for example 6.2045 or 13/16.`,
      );
    },
  );

  return (
    <div className="entry-body">
      <div className="entry-ident">
        <div>
          <div className="entry-serial">{active.unit.serial ?? '—'}</div>
          <p className="hint small">
            Group {active.unit.column} · axle {active.unit.position} of {lotSize} ·{' '}
            {active.unit.role === 'full_check'
              ? 'full check — every characteristic due'
              : 'follower — 100% checks and one verdict'}
          </p>
          {active.previousRecords > 0 && (
            <div className="warn-box" role="status">
              <strong>
                Repeat serial — seen on {active.previousRecords} other sheet(s).
              </strong>
              {active.previousSheets.length > 0 && (
                <ul className="warn-list">
                  {active.previousSheets.map((sheet) => (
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
        </div>
        <span className="pill submitted">
          {active.unit.role === 'full_check' ? 'Full check' : 'Follower'}
        </span>
      </div>

      {active.due.notes.map((note) => (
        <p className="hint small" key={note}>
          {note}
        </p>
      ))}

      {active.due.characteristics.map((characteristic) => (
        <div className="char-block" key={characteristic.no}>
          <div className="char-block-head">
            <span className="char-num">{String(characteristic.no).padStart(2, '0')}</span>
            <span className="char-name">{characteristic.label}</span>
            {characteristic.instrument && (
              <span className="char-instrument">{characteristic.instrument}</span>
            )}
          </div>
          {characteristic.expected && (
            <p className="char-rule">Expected {characteristic.expected}</p>
          )}
          {characteristic.rule && <p className="char-rule">{characteristic.rule}</p>}

          {characteristic.measures.length ? (
            <div className="ends">
              {characteristic.ends.map((end) => (
                <div key={end}>
                  <div className="end-label">{end} end</div>
                  <div className="measures">
                    {characteristic.measures.map((measure) => (
                      <div className="measure-field" key={measure.measureId}>
                        {indexesOf(measure).map((index) => {
                          const key = fieldKey(
                            characteristic.no,
                            measure.measureId,
                            end,
                            index,
                          );
                          return (
                            <Controller
                              key={index}
                              control={control}
                              name={measureField(key)}
                              rules={{
                                validate: (value) => {
                                  const raw = typeof value === 'string' ? value : '';
                                  return (
                                    !raw.trim() ||
                                    parseValue(measure, raw) !== null ||
                                    'Enter a number'
                                  );
                                },
                              }}
                              render={({ field, fieldState }) => {
                                const text = typeof field.value === 'string' ? field.value : '';
                                const parsed = parseValue(measure, text);
                                const outOfTolerance =
                                  parsed !== null &&
                                  ((measure.lsl !== null && parsed < measure.lsl) ||
                                    (measure.usl !== null && parsed > measure.usl));
                                const state = fieldState.error
                                  ? 'is-bad'
                                  : parsed === null
                                    ? ''
                                    : outOfTolerance
                                      ? 'is-bad'
                                      : 'is-ok';
                                return (
                                  <div>
                                    {(characteristic.measures.length > 1 ||
                                      indexesOf(measure).length > 1) && (
                                      <span className="measure-label">
                                        {titleOf(measure, index)}
                                      </span>
                                    )}
                                    <div className={`measure-input ${state}`}>
                                      {measure.prefix && (
                                        <span className="prefix">{measure.prefix}</span>
                                      )}
                                      <input
                                        ref={field.ref}
                                        name={field.name}
                                        value={text}
                                        onBlur={field.onBlur}
                                        inputMode="decimal"
                                        autoComplete="off"
                                        aria-invalid={Boolean(fieldState.error)}
                                        aria-label={`${characteristic.label}, ${end} end, ${titleOf(measure, index)}`}
                                        onChange={(event) =>
                                          // Keep whatever can be part of a number; the
                                          // value is checked as it is typed.
                                          field.onChange(
                                            event.target.value.replace(/[^0-9.,/\- ]/g, ''),
                                          )
                                        }
                                      />
                                    </div>
                                    <div
                                      className={`tolerance ${fieldState.error ? 'is-bad' : ''}`}
                                    >
                                      {fieldState.error
                                        ? String(fieldState.error.message)
                                        : toleranceLabel(measure)}
                                    </div>
                                  </div>
                                );
                              }}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="check-row">
              <span className="hint small">
                Recorded once for the axle — it covers both ends.
              </span>
              <PassFail
                value={formValues.checks[characteristic.no] ?? true}
                onChange={(passed) => setValue(checkField(characteristic.no), passed)}
              />
            </div>
          )}
        </div>
      ))}

      {active.unit.role === 'follower' && (
        <div className="check-row verdict-row">
          <span className="hint small">Summary verdict for this axle</span>
          <div className="segmented" role="group" aria-label="Summary verdict">
            <button
              type="button"
              className={formValues.verdict === 'acc' ? 'is-on-pass' : ''}
              onClick={() => setValue('verdict', 'acc')}
            >
              ACC
            </button>
            <button
              type="button"
              className={formValues.verdict === 'rej' ? 'is-on-fail' : ''}
              onClick={() => setValue('verdict', 'rej')}
            >
              REJ
            </button>
          </div>
        </div>
      )}

      <label className="field comment-field">
        <span>Comment (optional)</span>
        <Controller
          control={control}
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

      {saveError && (
        <p className="error" role="alert">
          {saveError}
        </p>
      )}

      <div className="entry-actions">
        <button
          type="button"
          className="button primary"
          onClick={() => void onSubmit()}
          disabled={saving}
        >
          {saving
            ? 'Saving…'
            : active.unit.role === 'full_check'
              ? 'Save readings'
              : 'Save verdict'}
        </button>
        <button type="button" className="button" onClick={onClose}>
          Close entry
        </button>
      </div>

      {result && (
        <div
          className={`entry-result ${
            result.missing.length
              ? 'is-open'
              : result.verdict === 'acc'
                ? 'is-acc'
                : result.verdict === 'rej'
                  ? 'is-rej'
                  : ''
          }`}
        >
          <strong>
            {result.missing.length
              ? 'Saved, but the axle is incomplete'
              : result.verdict === 'acc'
                ? 'ACCEPTED — ACC'
                : result.verdict === 'rej'
                  ? 'REJECTED — REJ'
                  : 'Saved'}
          </strong>
          <p className="hint small">
            {result.saved} value(s) stored · verdict decided by the server
          </p>
          {result.missing.length > 0 && (
            <>
              <p className="hint small">Still required:</p>
              <ul className="missing-list">
                {result.missing.map((key) => (
                  <li key={key}>{describeField(key, active.due)}</li>
                ))}
              </ul>
            </>
          )}
          {!result.missing.length && (
            <div className="entry-actions">
              <button type="button" className="button" onClick={onClose}>
                Next axle
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
