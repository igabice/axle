import { useCallback, useEffect, useState } from 'react';
import { request } from '../api';
import type {
  AdminUser,
  CreatedInvitation,
  EmailSettings,
  PendingInvitation,
  Role,
  RoleEntry,
  UserDetail as UserDetailData,
} from '../types';
import { errorMessage } from './errors';

const FAILED = 'Something went wrong. Try again.';

export interface InviteInput {
  name: string;
  email: string;
  badge?: string;
  roles: Role[];
}

export interface CreateUserInput {
  name: string;
  email?: string;
  badge?: string;
  password?: string;
  pin?: string;
  roles: Role[];
}

/** The roster, the pending invitations, the role catalogue and the email settings. */
export function useUsers() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [invitations, setInvitations] = useState<PendingInvitation[]>([]);
  const [roles, setRoles] = useState<RoleEntry[]>([]);
  const [emailSettings, setEmailSettings] = useState<EmailSettings | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [userList, roleList, invitationList, email] = await Promise.all([
        request<{ users: AdminUser[] }>('/api/admin/users'),
        request<{ roles: RoleEntry[] }>('/api/admin/roles'),
        request<{ invitations: PendingInvitation[] }>('/api/admin/invitations'),
        request<{ email: EmailSettings }>('/api/admin/email'),
      ]);
      setUsers(userList.users);
      setRoles(roleList.roles);
      setInvitations(invitationList.invitations);
      setEmailSettings(email.email);
    } catch (err) {
      setError(errorMessage(err, FAILED));
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const createUser = useCallback(
    async (input: CreateUserInput) => {
      const result = await request<{ user: AdminUser }>('/api/admin/users', {
        method: 'POST',
        body: input,
      });
      await reload();
      return result.user;
    },
    [reload],
  );

  const invite = useCallback(
    async (input: InviteInput) => {
      const result = await request<CreatedInvitation>('/api/admin/invitations', {
        method: 'POST',
        body: input,
      });
      await reload();
      return result;
    },
    [reload],
  );

  const revoke = useCallback(
    async (id: string) => {
      await request(`/api/admin/invitations/${id}`, { method: 'DELETE' });
      await reload();
    },
    [reload],
  );

  const updateRoles = useCallback(
    async (id: string, next: Role[]) => {
      await request(`/api/admin/users/${id}`, { method: 'PATCH', body: { roles: next } });
      await reload();
    },
    [reload],
  );

  const updatePin = useCallback(
    async (id: string, pin: string) => {
      await request(`/api/admin/users/${id}`, { method: 'PATCH', body: { pin } });
      await reload();
    },
    [reload],
  );

  const resetPassword = useCallback(
    async (id: string, password: string) => {
      await request(`/api/admin/users/${id}`, { method: 'PATCH', body: { password } });
      await reload();
    },
    [reload],
  );

  const setActive = useCallback(
    async (id: string, active: boolean) => {
      await request(`/api/admin/users/${id}`, { method: 'PATCH', body: { isActive: active } });
      await reload();
    },
    [reload],
  );

  return {
    users,
    invitations,
    roles,
    emailSettings,
    ready,
    error,
    setError,
    reload,
    create: createUser,
    invite,
    revoke,
    updateRoles,
    updatePin,
    resetPassword,
    setActive,
  };
}

/** One account, its activity and its change history, plus a field update. */
export function useUserDetail(id: string | undefined) {
  const [detail, setDetail] = useState<UserDetailData | null>(null);
  const [catalogue, setCatalogue] = useState<RoleEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const [loaded, roles] = await Promise.all([
        request<UserDetailData>(`/api/admin/users/${id}`),
        request<{ roles: RoleEntry[] }>('/api/admin/roles'),
      ]);
      setDetail(loaded);
      setCatalogue(roles.roles);
    } catch (err) {
      setError(errorMessage(err, FAILED));
    }
  }, [id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const update = useCallback(
    async (field: string, body: unknown, after?: () => void) => {
      if (!id) return;
      setBusy(field);
      setError(null);
      try {
        await request<{ user: AdminUser }>(`/api/admin/users/${id}`, { method: 'PATCH', body });
        after?.();
        await reload();
      } catch (err) {
        setError(errorMessage(err, FAILED));
      } finally {
        setBusy(null);
      }
    },
    [id, reload],
  );

  return { detail, catalogue, error, busy, reload, update };
}
