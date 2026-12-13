export type EndSide = 'ST' | 'NST';
export type UnitRole = 'full_check' | 'follower';
/** A role key. Roles are rows (app_role), so the set is not fixed here. */
export type UserRole = string;

export interface FrequencyDef {
  kind: 'every_axle' | 'one_in_ten' | 'sample_unit';
  n?: number;
  stated?: string | null;
}

export interface ConditionalRule {
  when: Record<string, string>;
  lsl?: number;
  usl?: number;
  min?: number;
  max?: number;
}

export interface MeasureDef {
  id: string;
  lsl?: number;
  usl?: number;
  min?: number;
  max?: number;
  decimals?: number;
  unit?: string;
  entry?: { prefix?: string; digits?: number };
  rules?: ConditionalRule[];
  readings?: string[];
  verify?: string;
}

export interface CharacteristicDef {
  no: number;
  id: string;
  label: string;
  type: 'measure' | 'attribute' | 'gauge';
  ends?: EndSide[];
  measures?: MeasureDef[];
  expected?: string;
  rule?: string;
  instrument?: string;
  frequency?: FrequencyDef;
  notes?: string[];
}

export interface SessionFieldDef {
  id: string;
  label: string;
  type: string;
  required?: boolean;
  options?: string[];
  labels?: Record<string, string>;
  default?: string;
  readOnly?: boolean;
  note?: string;
}

export interface SamplingDef {
  rule: string;
  lotSize: number;
  columns: number;
  unknownFrequencyPolicy?: string;
  startup?: { requiresFullCheck: boolean; countsTowardGroup: boolean; assumption?: string };
  follower?: { captureEveryAxleChecks?: boolean; note?: string };
}

export interface TemplateDefinition {
  templateKey: string;
  title: string;
  document: {
    number: string;
    reference?: string;
    revision: string;
    issued?: string;
    preparedBy?: string;
    approvedBy?: string;
    pages?: number;
    controlNote?: string;
    revisionHistory?: {
      page: string;
      reason: string;
      date: string;
      reviewer: string;
      position: string;
    }[];
  };
  appliesTo: { axleClass?: string; axleSize?: string; partNumber?: string; drawingNumber?: string };
  standards?: string[];
  units: string;
  globalNotes: string[];
  session: { description?: string; fields: SessionFieldDef[] };
  sampling: SamplingDef;
  characteristics: CharacteristicDef[];
  signOff?: { fields: string[]; note?: string };
  processControl?: { id: string; rule: string; recordedOnSheet: boolean }[];
}
