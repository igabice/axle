import type { DueMeasure, DueSet } from '../types';

const MEASURE_TITLES: Record<string, string> = {
  overall_length_o: 'O dimension',
  brg_journal_dia_rough: 'Journal dia.',
  dust_guard_seat_dia: 'Seat dia.',
  wheel_seat_dia: 'Diameter',
  wheel_seat_roundness: 'Roundness',
  taper_outboard: 'Outboard',
  taper_inboard: 'Inboard',
  surface_finish: 'Finish',
  u_dimension: 'U dimension',
};

/** The short name of one reading: its own label, or the measure's. */
export function titleOf(measure: DueMeasure, index: number): string {
  if (measure.readings?.length) {
    const label = measure.readings[index - 1] ?? '';
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
  return MEASURE_TITLES[measure.measureId] ?? measure.measureId;
}

/** "Wheel seat — inboard end Diameter", for the error and missing summaries. */
export function describeField(key: string, due: DueSet): string {
  const [noRaw, measureId, end, indexRaw] = key.split('|');
  const no = Number(noRaw);
  const characteristic = due.characteristics.find((candidate) => candidate.no === no);
  const measure = characteristic?.measures.find((candidate) => candidate.measureId === measureId);
  const title = measure ? titleOf(measure, Number(indexRaw)) : '';
  const where = [end, title].filter(Boolean).join(' ');
  const label = characteristic?.label ?? `Characteristic ${no}`;
  return where ? `${label} — ${where}` : label;
}
