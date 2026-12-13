import type { SessionStatus, Verdict } from './record';

export interface QueueRow {
  id: string;
  session_date: string;
  shift: string | null;
  operator_initial: string;
  wheelset_size: 'R' | 'OS' | null;
  status: SessionStatus;
  started_at: string;
  submitted_at: string | null;
  template_key: string;
  document_number: string;
  document_revision: string;
  unit_count: number;
  reject_count: number;
  opened_by: string | null;
  /** Set when the opener is still an account in the roster. */
  opened_by_name: string | null;
  signed_at?: string | null;
}

/** A person who appears in the records list, for the user filter. */
export interface RecordOwner {
  id: string;
  name: string;
}

export interface SessionPage {
  sessions: QueueRow[];
  total: number;
  limit: number;
  offset: number;
}

export interface RecordHit {
  sessionId: string;
  sessionDate: string;
  status: SessionStatus;
  wheelsetSize: string | null;
  documentNumber: string;
  documentRevision: string;
  role: 'full_check' | 'follower';
  verdict: Verdict;
  column: number;
  position: number;
}
