import type { DueMeasure, DueSet } from '../types';

/** The form field name for one measurement. */
export function fieldKey(no: number, measureId: string, end: string, index: number): string {
  return `${no}|${measureId}|${end}|${index}`;
}

/** The reading indexes a measure carries; a plain measure has one. */
export function indexesOf(measure: DueMeasure): number[] {
  return measure.readings?.length ? measure.readings.map((_, index) => index + 1) : [1];
}

/** The measurement that opens focused when an axle entry starts. */
export function firstMeasureKey(due: DueSet): string | null {
  for (const characteristic of due.characteristics) {
    if (!characteristic.ends.length) continue;
    for (const measure of characteristic.measures) {
      const [index] = indexesOf(measure);
      return fieldKey(characteristic.no, measure.measureId, characteristic.ends[0], index);
    }
  }
  return null;
}

/**
 * Reads what the operator typed, and nothing more: it must be a number.
 * A decimal may use a dot or a comma; a fraction may be written 13/16 or
 * 6 13/16. A prefixed measure (e.g. "6.20") may be typed as its trailing
 * digits, the way the operator reads the micrometer, or in full.
 */
export function parseValue(measure: DueMeasure, raw: string): number | null {
  const text = raw.trim().replace(/,/g, '.').replace(/\s+/g, ' ');
  if (!text) return null;

  const mixed = text.match(/^(-?\d+) (\d+)\/(\d+)$/);
  if (mixed) {
    const whole = Number(mixed[1]);
    const divisor = Number(mixed[3]);
    if (!divisor) return null;
    return whole + Math.sign(whole || 1) * (Number(mixed[2]) / divisor);
  }

  const fraction = text.match(/^(-?\d+)\/(\d+)$/);
  if (fraction) {
    const divisor = Number(fraction[2]);
    if (!divisor) return null;
    return Number(fraction[1]) / divisor;
  }

  const candidate = measure.prefix && !text.includes('.') ? `${measure.prefix}${text}` : text;
  const value = Number(candidate);
  return Number.isFinite(value) ? value : null;
}

/** A stored value as the operator typed it, with the prefix left off. */
export function displayValue(measure: DueMeasure, value: number): string {
  const formatted = value.toFixed(measure.decimals ?? 3);
  if (measure.prefix && formatted.startsWith(measure.prefix)) {
    return formatted.slice(measure.prefix.length);
  }
  return formatted;
}
