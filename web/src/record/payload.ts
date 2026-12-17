import type { DueSet, Unit } from '../types';
import { displayValue, fieldKey, indexesOf, parseValue } from './reading';

export type EndVerdict = 'acc' | 'rej';

export interface EntryForm {
  /** Typed text for each measurement, keyed by fieldKey(). */
  measures: Record<string, string>;
  /** One pass/fail per characteristic that has no measurement. */
  checks: Record<string, boolean>;
  verdict: EndVerdict;
  /** Optional note for this axle. */
  comment: string;
}

export interface ReadingInput {
  characteristicNo: number;
  measureId: string;
  endSide: string;
  readingIndex: number;
  value: number;
}

export interface CheckInput {
  characteristicNo: number;
  passed: boolean;
}

export type SaveBody = {
  readings: ReadingInput[];
  checks: CheckInput[];
  verdict?: EndVerdict;
  comment?: string;
};

export function emptyEntry(): EntryForm {
  return { measures: {}, checks: {}, verdict: 'acc', comment: '' };
}

/** Fills the form from the readings already stored on an axle. */
export function entryFromUnit(unit: Unit): EntryForm {
  const entry = emptyEntry();
  if (!unit.due) return entry;

  for (const characteristic of unit.due.characteristics) {
    const readings = unit.readings.filter(
      (reading) => reading.characteristicNo === characteristic.no,
    );

    if (characteristic.measures.length) {
      for (const measure of characteristic.measures) {
        for (const end of characteristic.ends) {
          for (const index of indexesOf(measure)) {
            const reading = readings.find(
              (candidate) =>
                candidate.measureId === measure.measureId &&
                candidate.endSide === end &&
                candidate.readingIndex === index,
            );
            if (reading && reading.value !== null) {
              entry.measures[fieldKey(characteristic.no, measure.measureId, end, index)] =
                displayValue(measure, reading.value);
            }
          }
        }
      }
    } else {
      entry.checks[characteristic.no] = readings.length
        ? readings.every((reading) => reading.passed !== false)
        : true;
    }
  }

  entry.verdict = unit.verdict ?? 'acc';
  entry.comment = unit.comment ?? '';
  return entry;
}

/**
 * The body for a readings save. Returns null when the entry holds neither a
 * measured value nor a pass/fail, which the caller reports.
 */
export function buildSaveBody(
  due: DueSet,
  form: EntryForm,
  role: 'full_check' | 'follower',
): SaveBody | null {
  const readings: ReadingInput[] = [];
  const checks: CheckInput[] = [];

  for (const characteristic of due.characteristics) {
    if (characteristic.measures.length) {
      for (const measure of characteristic.measures) {
        for (const end of characteristic.ends) {
          for (const index of indexesOf(measure)) {
            const key = fieldKey(characteristic.no, measure.measureId, end, index);
            const value = parseValue(measure, form.measures[key] ?? '');
            if (value === null) continue;
            readings.push({
              characteristicNo: characteristic.no,
              measureId: measure.measureId,
              endSide: end,
              readingIndex: index,
              value,
            });
          }
        }
      }
    } else {
      checks.push({
        characteristicNo: characteristic.no,
        passed: form.checks[characteristic.no] ?? true,
      });
    }
  }

  if (!readings.length && !checks.length) return null;

  const body: SaveBody = {
    readings,
    checks,
    comment: form.comment.trim(),
  };
  if (role === 'follower') body.verdict = form.verdict;
  return body;
}
