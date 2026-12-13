import type { Role } from './auth';

export interface RoleEntry {
  key: Role;
  label: string;
  summary: string;
  isSystem: boolean;
  permissions: string[];
  members: { id: string; name: string; active: boolean }[];
}

/** A field of the access model, defined in the API next to the route it guards. */
export interface PermissionEntry {
  key: string;
  label: string;
  description: string;
  group: string;
  /** Roles that currently grant this permission. */
  roles: string[];
  sortOrder?: number;
}
