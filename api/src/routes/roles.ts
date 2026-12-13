import { Router } from 'express';
import { db, type Queryable } from '../db.ts';
import { recordEvent } from '../audit.ts';
import { requireAuth, requirePermission } from '../auth.ts';
import { asString, badRequest, conflict, HttpError, notFound, param } from '../http.ts';
import { isPermissionKey, PERMISSION, PERMISSION_CATALOGUE } from '../permissions.ts';

/**
 * Roles are local data: "night shift lead" is a real role here and nowhere
 * else, so a shop creates and shapes them. Permissions are not — they are the
 * fixed catalogue in permissions.ts, one entry per route guard, and a role
 * grants a subset of them. Nothing can invent a permission at runtime.
 */
export const rolesRouter = Router();

rolesRouter.use(requireAuth);

const ROLE_KEY = /^[a-z][a-z0-9_]{1,39}$/;

/** The two permissions the administrator role may never lose. */
const ADMIN_CORE = [PERMISSION.rolesManage, PERMISSION.usersManage];

interface RoleRow {
  key: string;
  label: string;
  summary: string;
  is_system: boolean;
  permissions: string[];
  member_count: number;
}

interface MemberRow {
  role: string;
  id: string;
  display_name: string;
  is_active: boolean;
}

const ROLE_SELECT = `
  select r.key, r.label, r.summary, r.is_system,
         coalesce(jsonb_agg(distinct rp.permission_key) filter (where rp.permission_key is not null), '[]'::jsonb) as permissions,
         (select count(*)::int from app_user_role ur where ur.role = r.key) as member_count
    from app_role r
    left join app_role_permission rp on rp.role_key = r.key
`;

function mapRole(row: RoleRow, members: MemberRow[]) {
  return {
    key: row.key,
    label: row.label,
    summary: row.summary,
    isSystem: row.is_system,
    permissions: row.permissions ?? [],
    members: members
      .filter((member) => member.role === row.key)
      .map((member) => ({ id: member.id, name: member.display_name, active: member.is_active })),
  };
}

async function membersOf(database: Queryable): Promise<MemberRow[]> {
  const { rows } = await database.query<MemberRow>(
    `select ur.role, u.id, u.display_name, u.is_active
       from app_user_role ur
       join app_user u on u.id = ur.user_id
      order by u.display_name`,
  );
  return rows;
}

async function loadRoles(database: Queryable) {
  const [{ rows }, members] = await Promise.all([
    database.query<RoleRow>(
      `${ROLE_SELECT} group by r.key order by r.is_system desc, r.label`,
    ),
    membersOf(database),
  ]);
  return rows.map((row) => mapRole(row, members));
}

async function loadRole(database: Queryable, key: string) {
  const { rows } = await database.query<RoleRow>(`${ROLE_SELECT} where r.key = $1 group by r.key`, [key]);
  if (!rows[0]) return undefined;
  return mapRole(rows[0], await membersOf(database));
}

function optionalText(value: unknown, field: string, max: number): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') badRequest(`${field} must be text`);
  const trimmed = value.trim();
  if (trimmed.length > max) badRequest(`${field} is too long`);
  return trimmed;
}

/** `Night shift lead` -> `night_shift_lead`, for a key nobody had to type. */
function keyFrom(label: string): string {
  const slug = label
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (!slug || !/^[a-z]/.test(slug)) badRequest('give the key explicitly; this label has no letters to build one from');
  return slug;
}

/**
 * A role may only grant keys from the catalogue. A typo is a 400, never a
 * silent extra field that no route checks.
 */
function readPermissionKeys(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) badRequest('permissions must be a list');
  const keys = [
    ...new Set(value.map((entry) => (typeof entry === 'string' ? entry.trim() : '')).filter(Boolean)),
  ];
  const unknown = keys.filter((key) => !isPermissionKey(key));
  if (unknown.length) badRequest(`unknown permission: ${unknown.join(', ')}`);
  return keys;
}

/** The administrator role is the shop's way back in; keep both doors open. */
function assertAdminKeepsCore(key: string, permissions: string[]) {
  if (key !== 'admin') return;
  const missing = ADMIN_CORE.filter((permission) => !permissions.includes(permission));
  if (missing.length) {
    badRequest(`the administrator role must keep ${missing.join(' and ')}`);
  }
}

/** No edit may leave the person making it without the right to undo it. */
async function assertActorCanManage(database: Queryable, actorId: string) {
  const { rows } = await database.query<{ ok: boolean }>(
    `select exists(
       select 1
         from app_user_role r
         join app_role_permission p on p.role_key = r.role
        where r.user_id = $1 and p.permission_key = $2
     ) as ok`,
    [actorId, PERMISSION.rolesManage],
  );
  if (!rows[0]?.ok) {
    throw new HttpError(400, 'this change would remove your own ability to manage roles');
  }
}

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

rolesRouter.get(
  '/roles',
  // The user screen needs role names to assign them; it need not edit roles.
  requirePermission(PERMISSION.rolesManage, PERMISSION.usersManage),
  async (_req, res) => {
    res.json({ roles: await loadRoles(db()) });
  },
);

rolesRouter.post('/roles', requirePermission(PERMISSION.rolesManage), async (req, res) => {
  const database = db();
  const body = req.body ?? {};
  const label = asString(body.label, 'label', 80);
  const summary = optionalText(body.summary, 'summary', 400);
  const key = body.key === undefined || body.key === null || body.key === ''
    ? keyFrom(label)
    : asString(body.key, 'key', 40).toLowerCase();
  if (!ROLE_KEY.test(key)) badRequest('a role key is lower_snake_case, 2 to 40 characters');
  const permissions = readPermissionKeys(body.permissions);

  const existing = await database.query('select 1 from app_role where key = $1', [key]);
  if (existing.rows[0]) conflict(`a role with the key ${key} already exists`);

  await database.transaction(async (tx) => {
    await tx.query(
      'insert into app_role (key, label, summary, is_system) values ($1, $2, $3, false)',
      [key, label, summary],
    );
    for (const permission of permissions) {
      await tx.query('insert into app_role_permission (role_key, permission_key) values ($1, $2)', [
        key,
        permission,
      ]);
    }
    await recordEvent(tx, 'app_role', key, 'role_created', req.user?.name, { label, summary, permissions });
  });

  res.status(201).json({ role: await loadRole(database, key) });
});

rolesRouter.patch('/roles/:key', requirePermission(PERMISSION.rolesManage), async (req, res) => {
  const database = db();
  const key = param(req, 'key');
  const current = await loadRole(database, key);
  if (!current) notFound('no role with that key');

  const body = req.body ?? {};
  const label = body.label === undefined ? current.label : asString(body.label, 'label', 80);
  const summary = body.summary === undefined ? current.summary : optionalText(body.summary, 'summary', 400);
  const permissions =
    body.permissions === undefined
      ? current.permissions
      : readPermissionKeys(body.permissions);

  assertAdminKeepsCore(key, permissions);

  await database.transaction(async (tx) => {
    await tx.query(
      'update app_role set label = $2, summary = $3, updated_at = now() where key = $1',
      [key, label, summary],
    );
    if (body.permissions !== undefined) {
      await tx.query('delete from app_role_permission where role_key = $1', [key]);
      for (const permission of permissions) {
        await tx.query('insert into app_role_permission (role_key, permission_key) values ($1, $2)', [
          key,
          permission,
        ]);
      }
    }
    if (req.user) await assertActorCanManage(tx, req.user.id);
    await recordEvent(tx, 'app_role', key, 'role_updated', req.user?.name, {
      before: { label: current.label, summary: current.summary, permissions: current.permissions },
      after: { label, summary, permissions },
    });
  });

  res.json({ role: await loadRole(database, key) });
});

rolesRouter.delete('/roles/:key', requirePermission(PERMISSION.rolesManage), async (req, res) => {
  const database = db();
  const key = param(req, 'key');
  const current = await loadRole(database, key);
  if (!current) notFound('no role with that key');
  if (current.isSystem) badRequest('a system role cannot be deleted; change what it grants instead');

  // Stripping a role from people by deleting it would be a silent revocation.
  const held = await database.query<{ n: number }>(
    `select count(*)::int as n from app_user_role where role = $1`,
    [key],
  );
  const members = Number(held.rows[0]?.n ?? 0);
  if (members > 0) {
    conflict(`${current.label} is held by ${members} account${members === 1 ? '' : 's'}; reassign them first`);
  }

  const pending = await database.query<{ n: number }>(
    `select count(*)::int as n
       from user_invitation
      where accepted_at is null and revoked_at is null and roles ? $1`,
    [key],
  );
  if (Number(pending.rows[0]?.n ?? 0) > 0) {
    conflict(`a pending invitation offers ${current.label}; revoke it first`);
  }

  await database.transaction(async (tx) => {
    await tx.query('delete from app_role where key = $1', [key]);
    await recordEvent(tx, 'app_role', key, 'role_deleted', req.user?.name, {
      label: current.label,
      permissions: current.permissions,
    });
  });

  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------

/**
 * The catalogue is code, so this is a read: it adds the roles that grant each
 * key and nothing else. There is no way to add, rename or remove a permission
 * over HTTP.
 */
rolesRouter.get('/permissions', requirePermission(PERMISSION.rolesManage), async (_req, res) => {
  const { rows } = await db().query<{ permission_key: string; role_key: string }>(
    'select permission_key, role_key from app_role_permission order by role_key',
  );
  res.json({
    permissions: PERMISSION_CATALOGUE.map((permission) => ({
      key: permission.key,
      label: permission.label,
      description: permission.description,
      group: permission.group,
      sortOrder: permission.sortOrder,
      roles: rows
        .filter((row) => row.permission_key === permission.key)
        .map((row) => row.role_key),
    })),
  });
});
