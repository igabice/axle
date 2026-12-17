import type { Request, Response } from 'express';
import Joi from 'joi';
import { db, type Db } from '../db.ts';
import { recordEvent } from '../audit.ts';
import { badRequest, conflict, HttpError, notFound, param } from '../http.ts';
import { isPermissionKey, PERMISSION, PERMISSION_CATALOGUE } from '../permissions.ts';
import { customMessage, requiredText, validate } from '../validation.ts';
import type { Prisma } from '../generated/prisma/client.ts';

/**
 * Roles are local data: "night shift lead" is a real role here and nowhere
 * else, so a shop creates and shapes them. Permissions are not — they are the
 * fixed catalogue in permissions.ts, one entry per route guard, and a role
 * grants a subset of them. Nothing can invent a permission at runtime.
 */

const ROLE_KEY = /^[a-z][a-z0-9_]{1,39}$/;

/** The two permissions the administrator role may never lose. */
const ADMIN_CORE = [PERMISSION.rolesManage, PERMISSION.usersManage];

const summarySchema = Joi.string().trim().max(400).allow(null, '').messages({
  'string.base': 'summary must be text',
  'string.max': 'summary is too long',
});

const roleKeySchema = Joi.any().custom((value, helpers) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !value.trim()) return customMessage(helpers, 'key is required');
  const key = value.trim().toLowerCase();
  if (key.length > 40) return customMessage(helpers, 'key is too long');
  if (!ROLE_KEY.test(key)) {
    return customMessage(helpers, 'a role key is lower_snake_case, 2 to 40 characters');
  }
  return key;
});

const permissionListSchema = Joi.any().custom((value, helpers) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return customMessage(helpers, 'permissions must be a list');
  const keys = [
    ...new Set(value.map((entry) => (typeof entry === 'string' ? entry.trim() : '')).filter(Boolean)),
  ];
  const unknown = keys.filter((key) => !isPermissionKey(key));
  if (unknown.length) return customMessage(helpers, `unknown permission: ${unknown.join(', ')}`);
  return keys;
});

interface RoleCreateBody {
  label: string;
  summary?: string | null;
  key?: string | null;
  permissions?: string[];
}

interface RolePatchBody {
  label?: string;
  summary?: string | null;
  permissions?: string[];
}

const roleCreateSchema = Joi.object({
  label: requiredText('label', 80),
  summary: summarySchema,
  key: roleKeySchema,
  permissions: permissionListSchema.default([]),
});

const rolePatchSchema = Joi.object({
  label: requiredText('label', 80).optional(),
  summary: summarySchema,
  permissions: permissionListSchema,
});

type RoleWithRelations = Prisma.AppRoleGetPayload<{
  include: { permissions: true; userRoles: { include: { user: true } } };
}>;

const ROLE_INCLUDE = {
  permissions: true,
  userRoles: { include: { user: true } },
} satisfies Prisma.AppRoleInclude;

function mapRole(role: RoleWithRelations) {
  const members = role.userRoles
    .map((entry) => ({
      id: entry.userId,
      name: entry.user.displayName,
      active: entry.user.isActive,
    }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return {
    key: role.key,
    label: role.label,
    summary: role.summary,
    isSystem: role.isSystem,
    permissions: role.permissions.map((entry) => entry.permissionKey).sort(),
    members,
  };
}

async function loadRoles(database: Db) {
  const rows = await database.appRole.findMany({
    orderBy: [{ isSystem: 'desc' }, { label: 'asc' }],
    include: ROLE_INCLUDE,
  });
  return rows.map(mapRole);
}

async function loadRole(database: Db, key: string) {
  const row = await database.appRole.findUnique({
    where: { key },
    include: ROLE_INCLUDE,
  });
  return row ? mapRole(row) : undefined;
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

/** The administrator role is the shop's way back in; keep both doors open. */
function assertAdminKeepsCore(key: string, permissions: string[]) {
  if (key !== 'admin') return;
  const missing = ADMIN_CORE.filter((permission) => !permissions.includes(permission));
  if (missing.length) {
    badRequest(`the administrator role must keep ${missing.join(' and ')}`);
  }
}

/** No edit may leave the person making it without the right to undo it. */
async function assertActorCanManage(database: Db, actorId: string) {
  const grant = await database.appUserRole.findFirst({
    where: {
      userId: actorId,
      roleRef: {
        is: { permissions: { some: { permissionKey: PERMISSION.rolesManage } } },
      },
    },
    select: { role: true },
  });
  if (!grant) {
    throw new HttpError(400, 'this change would remove your own ability to manage roles');
  }
}

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

// The user screen needs role names to assign them; it need not edit roles.
export async function listRoles(_req: Request, res: Response) {
  res.json({ roles: await loadRoles(db()) });
}

export async function createRole(req: Request, res: Response) {
  const database = db();
  const body = validate<RoleCreateBody>(roleCreateSchema, req.body ?? {});
  const label = body.label;
  const summary = body.summary ?? '';
  const key = body.key ? body.key : keyFrom(label);
  const permissions = body.permissions ?? [];

  const existing = await database.appRole.findUnique({ where: { key }, select: { key: true } });
  if (existing) conflict(`a role with the key ${key} already exists`);

  await database.$transaction(async (tx) => {
    await tx.appRole.create({ data: { key, label, summary, isSystem: false } });
    if (permissions.length) {
      await tx.appRolePermission.createMany({
        data: permissions.map((permissionKey) => ({ roleKey: key, permissionKey })),
      });
    }
    await recordEvent(tx, 'app_role', key, 'role_created', req.user?.name, { label, summary, permissions });
  });

  res.status(201).json({ role: await loadRole(database, key) });
}

export async function patchRole(req: Request, res: Response) {
  const database = db();
  const key = param(req, 'key');
  const current = await loadRole(database, key);
  if (!current) notFound('no role with that key');

  const body = validate<RolePatchBody>(rolePatchSchema, req.body ?? {});
  const label = body.label ?? current.label;
  const summary = body.summary === undefined ? current.summary : (body.summary ?? '');
  const permissions =
    body.permissions === undefined ? current.permissions : (body.permissions ?? []);

  assertAdminKeepsCore(key, permissions);

  await database.$transaction(async (tx) => {
    await tx.appRole.update({
      where: { key },
      data: { label, summary, updatedAt: new Date() },
    });
    if (body.permissions !== undefined) {
      await tx.appRolePermission.deleteMany({ where: { roleKey: key } });
      if (permissions.length) {
        await tx.appRolePermission.createMany({
          data: permissions.map((permissionKey) => ({ roleKey: key, permissionKey })),
        });
      }
    }
    if (req.user) await assertActorCanManage(tx, req.user.id);
    await recordEvent(tx, 'app_role', key, 'role_updated', req.user?.name, {
      before: { label: current.label, summary: current.summary, permissions: current.permissions },
      after: { label, summary, permissions },
    });
  });

  res.json({ role: await loadRole(database, key) });
}

export async function deleteRole(req: Request, res: Response) {
  const database = db();
  const key = param(req, 'key');
  const current = await loadRole(database, key);
  if (!current) notFound('no role with that key');
  if (current.isSystem) badRequest('a system role cannot be deleted; change what it grants instead');

  // Stripping a role from people by deleting it would be a silent revocation.
  const members = await database.appUserRole.count({ where: { role: key } });
  if (members > 0) {
    conflict(`${current.label} is held by ${members} account${members === 1 ? '' : 's'}; reassign them first`);
  }

  const pending = await database.userInvitation.findMany({
    where: { acceptedAt: null, revokedAt: null },
    select: { roles: true },
  });
  const offered = pending.some(
    (invitation) => Array.isArray(invitation.roles) && invitation.roles.includes(key),
  );
  if (offered) {
    conflict(`a pending invitation offers ${current.label}; revoke it first`);
  }

  await database.$transaction(async (tx) => {
    await tx.appRole.delete({ where: { key } });
    await recordEvent(tx, 'app_role', key, 'role_deleted', req.user?.name, {
      label: current.label,
      permissions: current.permissions,
    });
  });

  res.json({ ok: true });
}

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------

/**
 * The catalogue is code, so this is a read: it adds the roles that grant each
 * key and nothing else. There is no way to add, rename or remove a permission
 * over HTTP.
 */
export async function listPermissions(_req: Request, res: Response) {
  const rows = await db().appRolePermission.findMany({
    orderBy: { roleKey: 'asc' },
    select: { permissionKey: true, roleKey: true },
  });
  res.json({
    permissions: PERMISSION_CATALOGUE.map((permission) => ({
      key: permission.key,
      label: permission.label,
      description: permission.description,
      group: permission.group,
      sortOrder: permission.sortOrder,
      roles: rows
        .filter((row) => row.permissionKey === permission.key)
        .map((row) => row.roleKey),
    })),
  });
}
