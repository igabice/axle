import type { Role } from './auth';
import type { SessionStatus } from './record';

export interface AdminUser {
  id: string;
  name: string;
  email: string | null;
  badge: string | null;
  hasPin: boolean;
  active: boolean;
  roles: Role[];
  createdAt: string;
  lastLoginAt: string | null;
}

/** A sheet opened by one account, as the admin user detail lists it. */
export interface UserRecordRow {
  id: string;
  sessionDate: string;
  status: SessionStatus;
  shift: string | null;
  wheelsetSize: 'R' | 'OS' | null;
  documentNumber: string;
  documentRevision: string;
  unitCount: number;
  rejectCount: number;
  startedAt: string;
  submittedAt: string | null;
  signedAt: string | null;
}

export interface UserActivity {
  records: number;
  signed: number;
  submitted: number;
  open: number;
  voids: number;
  axles: number;
  rejects: number;
  signatures: number;
}

export interface UserEvent {
  id: number | string;
  action: string;
  actor: string | null;
  payload: unknown;
  occurredAt: string;
}

export interface UserDetail {
  user: AdminUser;
  activity: UserActivity;
  records: UserRecordRow[];
  events: UserEvent[];
}
