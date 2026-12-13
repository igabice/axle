/**
 * The permission catalogue.
 *
 * A permission is a field of the access model, not something a shop invents:
 * each key below sits beside the `requirePermission()` calls that enforce it.
 * A role grants a subset of these keys and nothing else, so a grant can never
 * be a label that no route checks.
 *
 * Adding a permission is a code change: add it here, guard the route with it,
 * then grant it to a role from the Roles screen.
 */
export const PERMISSION = {
  sheetsOpen: 'sheets.open',
  sheetsEnter: 'sheets.enter',
  sheetsSign: 'sheets.sign',
  sheetsVoid: 'sheets.void',
  recordsRead: 'records.read',
  recordsExport: 'records.export',
  auditRead: 'audit.read',
  insightsRead: 'insights.read',
  templatesManage: 'templates.manage',
  usersManage: 'users.manage',
  rolesManage: 'roles.manage',
} as const;

export type PermissionKey = (typeof PERMISSION)[keyof typeof PERMISSION];

export type PermissionGroup = 'Sheets' | 'Records' | 'Administration';

export interface PermissionDefinition {
  key: PermissionKey;
  label: string;
  description: string;
  group: PermissionGroup;
  sortOrder: number;
}

export const PERMISSION_CATALOGUE: readonly PermissionDefinition[] = [
  {
    key: PERMISSION.sheetsOpen,
    label: 'Open a sheet',
    description: 'Start a new QAF 7.1-A31 sheet for a date and shift.',
    group: 'Sheets',
    sortOrder: 10,
  },
  {
    key: PERMISSION.sheetsEnter,
    label: 'Scan and record readings',
    description: 'Scan axle serials, enter readings, submit and record tool changes.',
    group: 'Sheets',
    sortOrder: 20,
  },
  {
    key: PERMISSION.sheetsSign,
    label: 'Sign a sheet',
    description: 'Sign a submitted sheet as reviewed or approved.',
    group: 'Sheets',
    sortOrder: 30,
  },
  {
    key: PERMISSION.sheetsVoid,
    label: 'Void a sheet',
    description: 'Void a sheet with a reason. The void itself stays in the audit trail.',
    group: 'Sheets',
    sortOrder: 40,
  },
  {
    key: PERMISSION.recordsRead,
    label: 'Read records',
    description: 'Review queue, record lookup by axle serial, and sheet detail.',
    group: 'Records',
    sortOrder: 50,
  },
  {
    key: PERMISSION.recordsExport,
    label: 'Export PDF/A copies',
    description: 'Download the signed record as a PDF/A copy of both form pages.',
    group: 'Records',
    sortOrder: 60,
  },
  {
    key: PERMISSION.auditRead,
    label: 'Read the audit trail',
    description: 'See every event recorded against a sheet.',
    group: 'Records',
    sortOrder: 70,
  },
  {
    key: PERMISSION.insightsRead,
    label: 'View insights',
    description: 'Record volume and reject-rate dashboard.',
    group: 'Records',
    sortOrder: 80,
  },
  {
    key: PERMISSION.templatesManage,
    label: 'Reload the template library',
    description: 'Re-read the controlled form definitions from disk.',
    group: 'Administration',
    sortOrder: 90,
  },
  {
    key: PERMISSION.usersManage,
    label: 'Manage people',
    description: 'Invite people, assign roles, set floor PINs, enable and disable accounts.',
    group: 'Administration',
    sortOrder: 100,
  },
  {
    key: PERMISSION.rolesManage,
    label: 'Manage roles',
    description: 'Create and edit roles, and decide which permission fields each one grants.',
    group: 'Administration',
    sortOrder: 110,
  },
];

export const PERMISSION_KEYS: readonly PermissionKey[] = PERMISSION_CATALOGUE.map(
  (permission) => permission.key,
);

export function isPermissionKey(key: string): key is PermissionKey {
  return (PERMISSION_KEYS as readonly string[]).includes(key);
}
