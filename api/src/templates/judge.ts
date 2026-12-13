import type { DueMeasure } from './resolver.ts';

export interface Judgement {
  passed: boolean | null;
  limits: {
    lsl: number | null;
    usl: number | null;
    unit: string;
    decimals: number;
    policy: 'between' | 'max' | 'min' | 'attribute' | 'unjudged';
  };
}

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * The server judges, always. The clients may colour a field red for the sake
 * of the person holding the micrometer, but the stored verdict is derived here
 * from the limits that are written next to the reading.
 */
export function judgeReading(
  measure: DueMeasure,
  input: { value?: number | null; textValue?: string | null },
): Judgement {
  const decimals = measure.decimals ?? 3;
  const policy =
    measure.lsl !== null && measure.usl !== null
      ? 'between'
      : measure.usl !== null
        ? 'max'
        : measure.lsl !== null
          ? 'min'
          : 'unjudged';

  const limits: Judgement['limits'] = {
    lsl: measure.lsl,
    usl: measure.usl,
    unit: measure.unit ?? 'in',
    decimals,
    policy,
  };

  if (input.value !== null && input.value !== undefined) {
    if (!Number.isFinite(input.value)) return { passed: null, limits };
    // Judge the value as entered. Rounding first would let a reading that is
    // out of tolerance pass because of the display precision.
    const value = input.value;
    let passed = true;
    if (measure.lsl !== null && value < measure.lsl) passed = false;
    if (measure.usl !== null && value > measure.usl) passed = false;
    return { passed, limits };
  }

  if (input.textValue === 'pass') return { passed: true, limits: { ...limits, policy: 'attribute' } };
  if (input.textValue === 'fail') return { passed: false, limits: { ...limits, policy: 'attribute' } };
  return { passed: null, limits };
}

/** Human label for the tolerance, as the operator should see it. */
export function toleranceLabel(measure: DueMeasure): string {
  const unit = measure.unit ?? '';
  if (measure.lsl !== null && measure.usl !== null) {
    return `${measure.lsl} – ${measure.usl}${unit ? ` ${unit}` : ''}`;
  }
  if (measure.usl !== null) return `max ${measure.usl}${unit ? ` ${unit}` : ''}`;
  if (measure.lsl !== null) return `min ${measure.lsl}${unit ? ` ${unit}` : ''}`;
  return '—';
}
