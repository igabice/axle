import type {
  CharacteristicDef,
  EndSide,
  MeasureDef,
  TemplateDefinition,
  UnitRole,
} from './types.ts';

export interface DueMeasure {
  measureId: string;
  lsl: number | null;
  usl: number | null;
  decimals: number;
  unit?: string;
  prefix?: string;
  digits?: number;
  readings?: string[];
  note?: string;
}

export interface DueCharacteristic {
  no: number;
  id: string;
  label: string;
  type: CharacteristicDef['type'];
  ends: EndSide[];
  instrument?: string;
  expected?: string;
  rule?: string;
  frequency: string;
  measures: DueMeasure[];
}

export interface DueSet {
  role: UnitRole;
  column: number;
  position: number;
  /** true for followers: the verso records serial + one verdict, nothing else. */
  verdictOnly: boolean;
  characteristics: DueCharacteristic[];
  notes: string[];
}

export interface DueInput {
  column: number;
  position: number;
  startup: boolean;
  isFirstUnit: boolean;
  wheelsetSize: 'R' | 'OS' | null;
}

/**
 * The one place that answers "what is the operator shown for this axle?".
 *
 * The paper says it by position: the first axle of each group of ten is
 * measured in full on the front, the other nine get serial + ACC/REJ on the
 * verso. Two questions in the discovery questionnaire can change this:
 *
 *   R2.1 — characteristics 5, 6, 7, 8 and 11 name an instrument but no
 *          frequency. The template's `unknownFrequencyPolicy` is the switch:
 *          "on_full_check" means they are measured on the sampled axle and
 *          not on followers.
 *   R2.2 — whether a start-up check is additional to the ten-count. The
 *          template's `sampling.startup` carries that, including whether the
 *          check counts toward the group.
 */
export function resolveDue(def: TemplateDefinition, input: DueInput): DueSet {
  const sampling = def.sampling;
  const startupPolicy = sampling.startup ?? { requiresFullCheck: true, countsTowardGroup: true };
  const startupForcesCheck = input.startup && input.isFirstUnit && startupPolicy.requiresFullCheck;
  const role: UnitRole = input.position === 1 || startupForcesCheck ? 'full_check' : 'follower';

  const notes: string[] = [];
  if (startupForcesCheck && input.position !== 1) {
    notes.push('Start-up check — full measurement even though this is not the first of a group.');
  }
  if (input.startup && !startupPolicy.countsTowardGroup) {
    notes.push('Start-up check recorded outside the ten-axle count (R2.2 to confirm).');
  }

  if (role === 'follower') {
    const capture = sampling.follower?.captureEveryAxleChecks ?? true;
    const checks = capture
      ? def.characteristics.filter((c) => c.frequency?.kind === 'every_axle')
      : [];
    return {
      role,
      column: input.column,
      position: input.position,
      verdictOnly: true,
      characteristics: checks.map((c) => toDueCharacteristic(c, input)),
      notes: [
        ...notes,
        'Record the serial and one verdict: ACC (summarised accuracy) or REJ.',
      ],
    };
  }

  return {
    role,
    column: input.column,
    position: input.position,
    verdictOnly: false,
    characteristics: def.characteristics.map((c) => toDueCharacteristic(c, input)),
    notes,
  };
}

function toDueCharacteristic(c: CharacteristicDef, input: DueInput): DueCharacteristic {
  return {
    no: c.no,
    id: c.id,
    label: c.label,
    type: c.type,
    ends: c.ends ?? ['ST', 'NST'],
    instrument: c.instrument,
    expected: c.expected,
    rule: c.rule,
    frequency: c.frequency?.kind ?? 'unstated',
    measures: (c.measures ?? []).map((m) => toDueMeasure(m, input)),
  };
}

/**
 * A measure may carry conditional limits — the wheel seat diameter differs
 * between regular (R) and oversize (OS) wheelsets. The rule is resolved here
 * and the answer is snapshotted onto the reading, so a later template change
 * cannot re-judge it.
 */
function toDueMeasure(m: MeasureDef, input: DueInput): DueMeasure {
  const matched = m.rules?.find((rule) =>
    Object.entries(rule.when).every(([key, expected]) => {
      // The template writes conditions in snake_case (wheelset_size); the
      // resolver is called with camelCase. Accept either, but only that field.
      const camel = key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
      const actual = (input as unknown as Record<string, unknown>)[camel];
      return actual === expected;
    }),
  );
  const lsl = matched?.lsl ?? matched?.min ?? m.lsl ?? m.min ?? null;
  const usl = matched?.usl ?? matched?.max ?? m.usl ?? m.max ?? null;
  return {
    measureId: m.id,
    lsl,
    usl,
    decimals: m.decimals ?? 3,
    unit: m.unit,
    prefix: m.entry?.prefix,
    digits: m.entry?.digits,
    readings: m.readings,
    note: m.verify,
  };
}

/** The next free slot on a sheet: column 1 positions 1–10, then column 2. */
export function nextSlot(unitsTaken: number, columns = 3, lotSize = 10) {
  const column = Math.floor(unitsTaken / lotSize) + 1;
  const position = (unitsTaken % lotSize) + 1;
  return { column, position, full: column > columns };
}
