import type { Request, Response } from 'express';
import Joi from 'joi';
import { db, type Db } from '../db.ts';
import { recordEvent } from '../audit.ts';
import { createInviteToken, hashInviteToken, hashSecret } from '../auth.ts';
import { config } from '../config.ts';
import { dateOnly } from '../dates.ts';
import { emailService } from '../email/index.ts';
import { renderInvitationEmail } from '../email/templates/invitation.ts';
import { badRequest, conflict, notFound, param } from '../http.ts';
import { PERMISSION } from '../permissions.ts';
import { customMessage, passwordText, requiredText, validate } from '../validation.ts';
import type { Prisma } from '../generated/prisma/client.ts';
import type { UserRole } from '../templates/types.ts';

// People are the keys to every other door, so only a user manager holds them.

const INVITE_TTL_DAYS = 7;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function roleListSchema(required: boolean) {
  const schema = Joi.array()
    .items(Joi.any())
    .custom((value: unknown[], helpers) => {
      if (value.length === 0) return customMessage(helpers, 'at least one role is required');
      const keys = [
        ...new Set(value.map((entry) => (typeof entry === 'string' ? entry.trim() : '')).filter(Boolean)),
      ];
      if (!keys.length) return customMessage(helpers, 'at least one role is required');
      if (keys.some((key) => !/^[a-z][a-z0-9_]{1,39}$/.test(key))) {
        return customMessage(helpers, 'roles must be role keys');
      }
      return keys;
    })
    .messages({
      'array.base': 'at least one role is required',
      'any.required': 'at least one role is required',
    });
  return required ? schema.required() : schema;
}

const createEmailSchema = Joi.string()
  .trim()
  .lowercase()
  .allow('', null)
  .default('')
  .messages({ 'string.base': 'email is not an email address' })
  .custom((value, helpers) =>
    value && !EMAIL_PATTERN.test(value)
      ? customMessage(helpers, 'email is not an email address')
      : value,
  );

const createBadgeSchema = Joi.string()
  .trim()
  .uppercase()
  .max(40)
  .allow('', null)
  .default('')
  .messages({ 'string.max': 'badge is too long' });

const createUserSchema = Joi.object({
  name: requiredText('name', 120),
  roles: roleListSchema(true),
  email: createEmailSchema,
  badge: createBadgeSchema,
  password: Joi.string().allow('', null).default(''),
  pin: Joi.string().trim().allow('', null).default(''),
}).custom((value, helpers) => {
  if (!value.email && !value.badge) {
    return customMessage(helpers, 'give an email for office sign-in, a badge for floor sign-in, or both');
  }
  if (value.email && !value.password) {
    return customMessage(helpers, 'a password is required for office sign-in');
  }
  if (value.password && !value.email) {
    return customMessage(helpers, 'an email is required for password sign-in');
  }
  if (value.badge && !value.pin) {
    return customMessage(helpers, 'a PIN is required for floor sign-in');
  }
  if (value.pin && !value.badge) {
    return customMessage(helpers, 'a badge is required for floor PIN sign-in');
  }
  if (value.password && value.password.length < 10) {
    return customMessage(helpers, 'choose a password of at least 10 characters');
  }
  if (value.pin && !/^\d{4,12}$/.test(value.pin)) {
    return customMessage(helpers, 'a PIN is 4 to 12 digits');
  }
  return value;
});

const pinPatchSchema = requiredText('pin', 20)
  .optional()
  .custom((value, helpers) =>
    /^\d{4,12}$/.test(value) ? value : customMessage(helpers, 'a PIN is 4 to 12 digits'),
  );

const patchUserSchema = Joi.object({
  roles: roleListSchema(false),
  isActive: Joi.any(),
  name: requiredText('name', 120).optional(),
  pin: pinPatchSchema,
  password: passwordText('password').optional(),
})
  .or('roles', 'isActive', 'name', 'pin', 'password')
  .messages({ 'object.missing': 'send roles, isActive, name, pin or password' });

const invitationCreateSchema = Joi.object({
  email: requiredText('email', 200)
    .lowercase()
    .custom((value, helpers) =>
      EMAIL_PATTERN.test(value) ? value : customMessage(helpers, 'email is not an email address'),
    ),
  name: requiredText('name', 120),
  roles: roleListSchema(true),
  badge: Joi.string()
    .trim()
    .uppercase()
    .max(40)
    .allow(null, '')
    .messages({ 'string.base': 'badge is required', 'string.max': 'badge is too long' }),
});

interface CreateUserBody {
  name: string;
  roles: UserRole[];
  email: string | null;
  badge: string | null;
  password: string | null;
  pin: string | null;
}

interface PatchUserBody {
  roles?: UserRole[];
  isActive?: unknown;
  name?: string;
  pin?: string;
  password?: string;
}

interface InvitationCreateBody {
  email: string;
  name: string;
  roles: UserRole[];
  badge?: string | null;
}

interface UserRecord {
  id: string;
  displayName: string;
  email: string | null;
  badge: string | null;
  pinHash: string | null;
  isActive: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
  roles: UserRole[];
}

function mapUser(row: UserRecord) {
  return {
    id: row.id,
    name: row.displayName,
    email: row.email,
    badge: row.badge,
    hasPin: row.pinHash !== null,
    active: row.isActive,
    roles: row.roles,
    createdAt: row.createdAt,
    lastLoginAt: row.lastLoginAt,
  };
}

async function loadUser(database: Db, id: string): Promise<UserRecord | undefined> {
  const row = await database.appUser.findUnique({
    where: { id },
    include: { userRoles: { select: { role: true }, orderBy: { role: 'asc' } } },
  });
  if (!row) return undefined;
  return {
    id: row.id,
    displayName: row.displayName,
    email: row.email,
    badge: row.badge,
    pinHash: row.pinHash,
    isActive: row.isActive,
    createdAt: row.createdAt,
    lastLoginAt: row.lastLoginAt,
    roles: row.userRoles.map((entry) => entry.role as UserRole),
  };
}

/** A role set must exist in the role table; Joi has already checked its shape. */
async function readRoles(database: Db, roles: UserRole[]): Promise<UserRole[]> {
  const rows = await database.appRole.findMany({
    where: { key: { in: roles } },
    select: { key: true },
  });
  const known = new Set(rows.map((row) => row.key));
  const missing = roles.filter((key) => !known.has(key));
  if (missing.length) badRequest(`unknown role: ${missing.join(', ')}`);
  return roles;
}

export async function listUsers(_req: Request, res: Response) {
  const rows = await db().appUser.findMany({
    orderBy: [{ isActive: 'desc' }, { displayName: 'asc' }],
    include: { userRoles: { select: { role: true }, orderBy: { role: 'asc' } } },
  });
  res.json({
    users: rows.map((row) =>
      mapUser({
        id: row.id,
        displayName: row.displayName,
        email: row.email,
        badge: row.badge,
        pinHash: row.pinHash,
        isActive: row.isActive,
        createdAt: row.createdAt,
        lastLoginAt: row.lastLoginAt,
        roles: row.userRoles.map((entry) => entry.role as UserRole),
      }),
    ),
  });
}

/**
 * Direct account creation: no invitation and no email. A user manager types
 * the first credentials here — email + password for office sign-in, badge +
 * PIN for the floor tablet, or both. The account is active at once.
 */
export async function createUser(req: Request, res: Response) {
  const database = db();
  const body = validate<CreateUserBody>(createUserSchema, req.body ?? {});
  const name = body.name;
  const email = body.email || null;
  const badge = body.badge || null;
  const password = body.password ?? '';
  const pin = body.pin ?? '';
  const roles = await readRoles(database, body.roles);

  if (email) {
    const taken = await database.appUser.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (taken) conflict('an account already uses this email');
  }
  if (badge) {
    const taken = await database.appUser.findUnique({ where: { badge }, select: { id: true } });
    if (taken) conflict(`badge ${badge} is already assigned`);
  }

  const id = await database.$transaction(async (tx) => {
    const inserted = await tx.appUser.create({
      data: {
        badge,
        email,
        displayName: name,
        pinHash: pin ? hashSecret(pin) : null,
        passwordHash: password ? hashSecret(password) : null,
      },
      select: { id: true },
    });
    const userId = inserted.id;
    await tx.appUserRole.createMany({
      data: roles.map((role) => ({ userId, role })),
    });
    await recordEvent(tx, 'app_user', userId, 'user_created', req.user?.name, {
      email,
      badge,
      roles,
      floorPin: Boolean(pin),
    });
    if (pin) {
      await recordEvent(tx, 'app_user', userId, 'user_pin_set', req.user?.name, { badge });
    }
    return userId;
  });

  const created = await loadUser(database, id);
  res.status(201).json({ user: mapUser(created!) });
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One account plus what it has done: the sheets it opened, the totals those
 * sheets make up, and the audit trail of changes made to the account itself.
 */
export async function getUser(req: Request, res: Response) {
  const database = db();
  const id = param(req, 'id');
  if (!UUID_PATTERN.test(id)) notFound('no user with that id');
  const user = await loadUser(database, id);
  if (!user) notFound('no user with that id');

  const records = await database.inspectionSession.findMany({
    where: { openedBy: id },
    orderBy: [{ sessionDate: 'desc' }, { startedAt: 'desc' }],
    take: 50,
    include: {
      template: { select: { documentNumber: true, documentRevision: true } },
      units: { select: { verdict: true } },
    },
  });

  const allSessions = await database.inspectionSession.findMany({
    where: { openedBy: id },
    select: { status: true, units: { select: { verdict: true } } },
  });
  const signatureCount = await database.sessionSignature.count({ where: { userId: id } });
  const events = await database.recordEvent.findMany({
    where: { entity: 'app_user', entityId: id },
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    take: 25,
  });

  const summary = {
    records: allSessions.length,
    signed: allSessions.filter((session) => session.status === 'signed').length,
    submitted: allSessions.filter((session) => session.status === 'submitted').length,
    open: allSessions.filter((session) => session.status === 'open').length,
    voids: allSessions.filter((session) => session.status === 'void').length,
    axles: allSessions.reduce((sum, session) => sum + session.units.length, 0),
    rejects: allSessions.reduce(
      (sum, session) => sum + session.units.filter((unit) => unit.verdict === 'rej').length,
      0,
    ),
  };

  res.json({
    user: mapUser(user),
    activity: { ...summary, signatures: signatureCount },
    records: records.map((row) => ({
      id: row.id,
      sessionDate: dateOnly(row.sessionDate),
      status: row.status,
      shift: row.shift,
      wheelsetSize: row.wheelsetSize,
      documentNumber: row.template.documentNumber,
      documentRevision: row.template.documentRevision,
      unitCount: row.units.length,
      rejectCount: row.units.filter((unit) => unit.verdict === 'rej').length,
      startedAt: row.startedAt,
      submittedAt: row.submittedAt,
      signedAt: row.signedAt,
    })),
    events: events.map((row) => ({
      id: row.id.toString(),
      action: row.action,
      actor: row.actor,
      payload: row.payload,
      occurredAt: row.occurredAt,
    })),
  });
}

/** Whether this deployment can actually send mail, and from whom. */
export function getEmailStatus(_req: Request, res: Response) {
  const service = emailService();
  res.json({
    email: {
      provider: service.provider,
      configured: service.configured,
      from: service.from,
      replyTo: service.replyTo ?? null,
    },
  });
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

export async function listInvitations(_req: Request, res: Response) {
  const rows = await db().userInvitation.findMany({
    where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    include: { inviter: { select: { displayName: true } } },
  });
  res.json({
    invitations: rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.displayName,
      badge: row.badge,
      roles: row.roles as unknown as UserRole[],
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      invitedBy: row.inviter?.displayName ?? null,
    })),
  });
}

/**
 * Creates the invitation and emails the accept link. The link is returned as
 * well, because delivery is not guaranteed: the admin keeps a way to hand it
 * over. Only a hash of the token is stored, so the database cannot mint one.
 */
export async function createInvitation(req: Request, res: Response) {
  const database = db();
  const body = validate<InvitationCreateBody>(invitationCreateSchema, req.body ?? {});
  const email = body.email;
  const name = body.name;
  const roles = await readRoles(database, body.roles);
  const badge = body.badge || null;

  const account = await database.appUser.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true },
  });
  if (account) conflict('an account already uses this email');

  if (badge) {
    const taken = await database.appUser.findUnique({ where: { badge }, select: { id: true } });
    if (taken) conflict(`badge ${badge} is already assigned`);
  }

  const pending = await database.userInvitation.findFirst({
    where: {
      email: { equals: email, mode: 'insensitive' },
      acceptedAt: null,
      revokedAt: null,
    },
    select: { id: true },
  });
  if (pending) conflict('an invitation is already pending for this email');

  const token = createInviteToken();
  const invitation = await database.userInvitation.create({
    data: {
      email,
      displayName: name,
      badge,
      roles: roles as unknown as Prisma.InputJsonValue,
      tokenHash: hashInviteToken(token),
      invitedBy: req.user?.id ?? null,
      expiresAt: new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000),
    },
  });

  await recordEvent(database, 'app_user', invitation.id, 'user_invited', req.user?.name, {
    email,
    roles,
    badge,
  });

  const acceptPath = `/invite/${token}`;
  const acceptUrl = `${config.appUrl}${acceptPath}`;
  const labels = await database.appRole.findMany({
    where: { key: { in: roles } },
    orderBy: { label: 'asc' },
    select: { label: true },
  });

  const rendered = renderInvitationEmail({
    name,
    email,
    invitedBy: req.user?.name,
    roleLabels: labels.map((row) => row.label),
    acceptUrl,
    expiresAt: invitation.expiresAt,
  });

  const delivery = await emailService().send({
    to: email,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });

  // Delivery is recorded separately from creation: "created but not sent" is a
  // state an administrator needs to see, not an error that hides the invite.
  await recordEvent(database, 'user_invitation', invitation.id, 'invitation_emailed', req.user?.name, {
    status: delivery.status,
    provider: delivery.provider,
    error: delivery.error ?? null,
  });

  res.status(201).json({
    invitation: {
      id: invitation.id,
      email: invitation.email,
      name: invitation.displayName,
      badge: invitation.badge,
      roles: invitation.roles as unknown as UserRole[],
      createdAt: invitation.createdAt,
      expiresAt: invitation.expiresAt,
    },
    acceptPath,
    acceptUrl,
    email: delivery,
  });
}

export async function revokeInvitation(req: Request, res: Response) {
  const database = db();
  const id = param(req, 'id');
  const revoked = await database.userInvitation.updateMany({
    where: { id, acceptedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (revoked.count === 0) notFound('no pending invitation with that id');
  const invitation = await database.userInvitation.findUnique({
    where: { id },
    select: { email: true },
  });
  await recordEvent(database, 'user_invitation', id, 'invitation_revoked', req.user?.name, {
    email: invitation?.email,
  });
  res.json({ ok: true });
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export async function patchUser(req: Request, res: Response) {
  const database = db();
  const id = param(req, 'id');
  const current = await loadUser(database, id);
  if (!current) notFound('no user with that id');

  const body = validate<PatchUserBody>(patchUserSchema, req.body ?? {});
  const hasRoles = body.roles !== undefined;
  const hasActive = body.isActive !== undefined;
  const hasName = body.name !== undefined;
  const hasPin = body.pin !== undefined;
  const hasPassword = body.password !== undefined;

  const roles = hasRoles ? await readRoles(database, body.roles!) : null;

  // The guard is about capability, not a role's name: whatever set of roles you
  // hand yourself, one of them must still let you manage people.
  if (roles && id === req.user?.id) {
    const grant = await database.appRolePermission.findFirst({
      where: { roleKey: { in: roles }, permissionKey: PERMISSION.usersManage },
      select: { roleKey: true },
    });
    if (!grant) badRequest('you cannot remove your own ability to manage people');
  }

  const isActive = hasActive ? body.isActive === true || body.isActive === 'true' : null;
  if (isActive === false && id === req.user?.id) badRequest('you cannot deactivate your own account');

  // The floor PIN is short by design, so it is only ever set here, by an
  // administrator, and only for an account that has a badge to type first.
  const pin = hasPin ? body.pin! : null;
  if (pin !== null && !current.badge) {
    badRequest('give the account a badge before setting a floor PIN');
  }

  // A manager may reset a forgotten office password. The audit trail records
  // who reset it, never the password itself.
  const password = hasPassword ? body.password! : null;
  if (password !== null && !current.email) {
    badRequest('give the account an email before setting a password');
  }

  const name = hasName ? body.name! : null;

  await database.$transaction(async (tx) => {
    const changes: Prisma.AppUserUpdateInput = {};
    if (name !== null) changes.displayName = name;
    if (isActive !== null) changes.isActive = isActive;
    if (pin !== null) changes.pinHash = hashSecret(pin);
    if (password !== null) changes.passwordHash = hashSecret(password);
    if (Object.keys(changes).length) {
      await tx.appUser.update({ where: { id }, data: changes });
    }
    if (roles) {
      await tx.appUserRole.deleteMany({ where: { userId: id } });
      await tx.appUserRole.createMany({
        data: roles.map((role) => ({ userId: id, role })),
      });
      await recordEvent(tx, 'app_user', id, 'user_roles_changed', req.user?.name, {
        before: current.roles,
        after: roles,
      });
    }
    if (isActive !== null && isActive !== current.isActive) {
      await recordEvent(tx, 'app_user', id, isActive ? 'user_activated' : 'user_deactivated', req.user?.name, {
        email: current.email,
        badge: current.badge,
      });
    }
    if (pin !== null) {
      await recordEvent(tx, 'app_user', id, 'user_pin_set', req.user?.name, { badge: current.badge });
    }
    if (password !== null) {
      await recordEvent(tx, 'app_user', id, 'user_password_reset', req.user?.name, {
        email: current.email,
      });
    }
  });

  const updated = await loadUser(database, id);
  res.json({ user: mapUser(updated!) });
}
