import { useCallback, useEffect, useState } from 'react';
import { request } from '../api';
import type { PermissionEntry, RoleEntry } from '../types';
import { errorMessage } from './errors';

const FAILED = 'Something went wrong. Try again.';

export interface RoleInput {
  label: string;
  summary: string;
  key?: string;
  permissions: string[];
}

/** The role rows and the fixed permission catalogue that they draw on. */
export function useRoles() {
  const [roles, setRoles] = useState<RoleEntry[]>([]);
  const [permissions, setPermissions] = useState<PermissionEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [roleList, permissionList] = await Promise.all([
        request<{ roles: RoleEntry[] }>('/api/admin/roles'),
        request<{ permissions: PermissionEntry[] }>('/api/admin/permissions'),
      ]);
      setRoles(roleList.roles);
      setPermissions(permissionList.permissions);
    } catch (err) {
      setError(errorMessage(err, FAILED));
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const createRole = useCallback(
    async (input: RoleInput) => {
      const result = await request<{ role: RoleEntry }>('/api/admin/roles', {
        method: 'POST',
        body: input,
      });
      await reload();
      return result.role;
    },
    [reload],
  );

  const updateRole = useCallback(
    async (key: string, input: RoleInput) => {
      const result = await request<{ role: RoleEntry }>(`/api/admin/roles/${key}`, {
        method: 'PATCH',
        body: input,
      });
      await reload();
      return result.role;
    },
    [reload],
  );

  const deleteRole = useCallback(
    async (key: string) => {
      await request(`/api/admin/roles/${key}`, { method: 'DELETE' });
      await reload();
    },
    [reload],
  );

  return { roles, permissions, ready, error, setError, reload, createRole, updateRole, deleteRole };
}
