import type { Role } from './auth';

export interface Invitation {
  id: string;
  email: string;
  name: string;
  badge: string | null;
  roles: Role[];
  createdAt: string;
  expiresAt: string;
}

export interface PendingInvitation extends Invitation {
  invitedBy: string | null;
}

export interface EmailDelivery {
  status: 'sent' | 'skipped' | 'failed';
  provider: string;
  id?: string;
  error?: string;
}

export interface EmailSettings {
  provider: string;
  configured: boolean;
  from: string;
  replyTo: string | null;
}

export interface CreatedInvitation {
  invitation: Invitation;
  acceptPath: string;
  acceptUrl: string;
  email: EmailDelivery;
}

export interface InvitationPreview {
  email: string;
  name: string;
  roles: Role[];
  expiresAt: string;
}
