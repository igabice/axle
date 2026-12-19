export type SessionStatus = 'open' | 'submitted' | 'signed' | 'void';
export type Verdict = 'acc' | 'rej' | null;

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
  type: 'measure' | 'attribute' | 'gauge';
  ends: ('ST' | 'NST')[];
  instrument?: string;
  expected?: string;
  rule?: string;
  frequency: string;
  measures: DueMeasure[];
}

export interface DueSet {
  role: 'full_check' | 'follower';
  column: number;
  position: number;
  verdictOnly: boolean;
  characteristics: DueCharacteristic[];
  notes: string[];
}

export interface Limits {
  lsl: number | null;
  usl: number | null;
  unit?: string;
  decimals?: number;
  policy?: string;
}

export interface Reading {
  id: string;
  characteristicNo: number;
  measureId: string;
  endSide: 'ST' | 'NST';
  readingIndex: number;
  value: number | null;
  textValue: string | null;
  passed: boolean | null;
  limits: Limits;
  instrument: string | null;
  enteredAt: string;
  enteredAtDevice: string | null;
}

export interface Unit {
  id: string;
  column: number;
  position: number;
  role: 'full_check' | 'follower';
  serial: string | null;
  verdict: Verdict;
  serialRecordedOn: string | null;
  comment: string | null;
  due: DueSet | null;
  readings: Reading[];
}

export interface Signature {
  id: string;
  session_id: string;
  role: string;
  signer_name: string;
  signed_at: string;
  method: string;
  meaning: 'recorded' | 'reviewed' | 'approved';
  comment: string | null;
  record_hash: string | null;
}

export interface DocumentControl {
  number: string;
  reference?: string;
  revision: string;
  issued?: string;
  preparedBy?: string;
  approvedBy?: string;
  pages?: number;
  controlNote?: string;
  revisionHistory?: { page: string; reason: string; date: string; reviewer: string; position: string }[];
}

export interface TemplateSummary {
  key: string;
  documentNumber: string;
  revision: string;
  title: string;
  units: string;
  document: DocumentControl;
  globalNotes: string[];
  sampling: {
    rule: string;
    lotSize: number;
    columns: number;
    columnMeaning?: string;
    followerDefinition?: string;
    fullCheckDefinition?: string;
  };
  signOff?: { fields: string[]; note?: string };
}

export interface SessionSummary {
  id: string;
  templateId: string;
  templateKey?: string;
  documentNumber?: string;
  documentRevision?: string;
  sessionDate: string;
  shift: string | null;
  operatorInitial: string;
  wheelsetSize: 'R' | 'OS' | null;
  startup: boolean;
  status: SessionStatus;
  startedAt: string;
  submittedAt: string | null;
  signedAt: string | null;
  clientUid: string;
  supersedesId: string | null;
  openedBy: string | null;
  recordHash: string | null;
}

export interface SessionRecord {
  session: SessionSummary;
  template: TemplateSummary;
  units: Unit[];
  signatures: Signature[];
}

export interface ScanUnit {
  id: string;
  column: number;
  position: number;
  role: 'full_check' | 'follower';
  serial: string;
  verdict: Verdict;
  serialRecordedOn: string | null;
}

export interface ScanPreviousSheet {
  unitId: string;
  sessionId: string;
  sessionDate: string;
  shift: string | null;
  status: SessionStatus;
  column: number;
  position: number;
  openedBy: string | null;
}

export interface ScanResult {
  unit: ScanUnit;
  due: DueSet;
  previousRecords: number;
  previousSheets?: ScanPreviousSheet[];
}

export interface ReadingsResult {
  unit: { id: string; column: number; position: number; role: string; serial: string };
  verdict: Verdict;
  saved: number;
  missing: string[];
  passed: boolean | null;
}

export interface AuditEvent {
  id: number | string;
  entity: string;
  entity_id: string;
  action: string;
  actor: string | null;
  payload: unknown;
  occurred_at: string;
}
