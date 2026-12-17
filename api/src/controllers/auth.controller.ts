import type { Request, Response } from 'express';
import Joi from 'joi';
import { db, type Db } from '../db.ts';
import {
  hashInviteToken,
  hashSecret,
  permissionsOf,
  signToken,
  verifySecret,
  type UserRole,
} from '../auth.ts';
import { recordEvent } from '../audit.ts';
import { HttpError } from '../http.ts';
import { passwordText, requiredText, validate } from '../validation.ts';
import type { Prisma } from '../generated/prisma/client.ts';

type UserRow = Prisma.AppUserGetPayload<object>;

const pinLoginSchema = Joi.object({
  badge: requiredText('badge', 40),
  pin: requiredText('pin', 20),
  deviceId: requiredText('deviceId', 120),
});

const loginSchema = Joi.object({
  email: requiredText('email', 200).lowercase(),
  password: requiredText('password', 200),
});

const changePasswordSchema = Joi.object({
  currentPassword: requiredText('currentPassword', 200),
  newPassword: passwordText('newPassword'),
});

const acceptInviteSchema = Joi.object({
  token: requiredText('token', 400),
  password: passwordText('password'),
});

async function rolesOf(userId: string, database: Db = db()): Promise<UserRole[]> {
  const rows = await database.appUserRole.findMany({
    where: { userId },
    select: { role: true },
  });
  return rows.map((row) => row.role as UserRole);
}

async function issue(user: UserRow) {
  const roles = await rolesOf(user.id);
  if (!roles.length) throw new HttpError(403, 'this account has no role assigned');
  await db().appUser.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });
  // Permissions travel with the sign-in so the web shell can hide what the
  // account cannot use. The API still checks every one of them per request.
  const permissions = await permissionsOf(user.id);
  return {
    token: signToken({ id: user.id, name: user.displayName, roles }),
    user: { id: user.id, name: user.displayName, email: user.email ?? null, roles, permissions },
  };
}

/**
 * Floor login: badge + PIN, only from an enrolled device.
 * A full password at a lathe ends up written on the machine, so the trade is a
 * short PIN, bound to a device the shop controls, rate-limited by the client.
 */
export async function pinLogin(req: Request, res: Response) {
  const { badge, pin, deviceId: deviceUid } = validate<{ badge: string; pin: string; deviceId: string }>(
    pinLoginSchema,
    req.body ?? {},
  );

  const device = await db().device.findFirst({
    where: { deviceUid, isActive: true },
    select: { id: true },
  });
  if (!device) throw new HttpError(403, 'this device is not enrolled');

  const user = await db().appUser.findFirst({ where: { badge, isActive: true } });
  if (!user || !verifySecret(pin, user.pinHash)) {
    throw new HttpError(401, 'badge or PIN is incorrect');
  }

  await db().device.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
  res.json(await issue(user));
}

/** Office login: email + password. Replaced by SSO if the shop has Entra/AD. */
export async function login(req: Request, res: Response) {
  const { email, password } = validate<{ email: string; password: string }>(loginSchema, req.body ?? {});

  const user = await db().appUser.findFirst({
    where: { email: { equals: email, mode: 'insensitive' }, isActive: true },
  });
  if (!user || !verifySecret(password, user.passwordHash)) {
    throw new HttpError(401, 'email or password is incorrect');
  }
  res.json(await issue(user));
}

export async function me(req: Request, res: Response) {
  const permissions = await permissionsOf(req.user!.id);
  const row = await db().appUser.findUnique({
    where: { id: req.user!.id },
    select: { email: true },
  });
  res.json({ user: { ...req.user, email: row?.email ?? null, permissions } });
}

/**
 * Changing your own office password needs the current one. A floor account
 * has no password, so it is refused with a clear message.
 */
export async function changePassword(req: Request, res: Response) {
  const { currentPassword, newPassword } = validate<{ currentPassword: string; newPassword: string }>(
    changePasswordSchema,
    req.body ?? {},
  );

  const user = await db().appUser.findUnique({ where: { id: req.user!.id } });
  if (!user || !user.passwordHash) throw new HttpError(400, 'this account has no password sign-in');
  if (!verifySecret(currentPassword, user.passwordHash)) {
    throw new HttpError(400, 'the current password is incorrect');
  }
  if (currentPassword === newPassword) {
    throw new HttpError(400, 'choose a password different from the current one');
  }

  await db().appUser.update({
    where: { id: user.id },
    data: { passwordHash: hashSecret(newPassword) },
  });
  await recordEvent(db(), 'app_user', user.id, 'user_password_changed', user.displayName, {
    self: true,
  });
  res.json({ ok: true });
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

/** What the invitee is being offered, so the page can name the roles. */
export async function getInvitation(req: Request, res: Response) {
  const token = typeof req.params.token === 'string' ? req.params.token : '';
  const invitation = await db().userInvitation.findFirst({
    where: {
      tokenHash: hashInviteToken(token),
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: { email: true, displayName: true, roles: true, expiresAt: true },
  });
  if (!invitation) throw new HttpError(404, 'this invitation has expired or was already used');
  res.json({
    email: invitation.email,
    name: invitation.displayName,
    roles: invitation.roles as unknown as UserRole[],
    expiresAt: invitation.expiresAt,
  });
}

/**
 * Redeeming an invitation is the only way an office account is created without
 * an admin knowing its password. The token dies the moment it is used.
 */
export async function acceptInvite(req: Request, res: Response) {
  const { token, password } = validate<{ token: string; password: string }>(
    acceptInviteSchema,
    req.body ?? {},
  );

  const tokenHash = hashInviteToken(token);
  const userId = await db().$transaction(async (tx) => {
    // Claim the invitation first: the conditional update locks the row and
    // makes a second concurrent redemption see zero rows.
    const claimed = await tx.userInvitation.updateMany({
      where: {
        tokenHash,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count === 0) throw new HttpError(404, 'this invitation has expired or was already used');
    const invitation = await tx.userInvitation.findUnique({ where: { tokenHash } });
    if (!invitation) throw new HttpError(404, 'this invitation has expired or was already used');
    const inviteRoles = invitation.roles as unknown as UserRole[];

    const existing = await tx.appUser.findFirst({
      where: { email: { equals: invitation.email, mode: 'insensitive' } },
    });
    // A badge on the invitation is a floor login, so it must still be free.
    if (invitation.badge) {
      const taken = await tx.appUser.findUnique({ where: { badge: invitation.badge }, select: { id: true } });
      if (taken) throw new HttpError(409, `badge ${invitation.badge} is already assigned`);
    }

    let id: string;
    if (existing) {
      if (existing.isActive) throw new HttpError(409, 'an account already uses this email');
      id = existing.id;
      await tx.appUser.update({
        where: { id },
        data: {
          passwordHash: hashSecret(password),
          isActive: true,
          lastLoginAt: new Date(),
          badge: invitation.badge ?? existing.badge,
        },
      });
    } else {
      const created = await tx.appUser.create({
        data: {
          email: invitation.email,
          displayName: invitation.displayName,
          badge: invitation.badge,
          passwordHash: hashSecret(password),
          lastLoginAt: new Date(),
        },
        select: { id: true },
      });
      id = created.id;
    }

    // The invitation names the access; nothing is inherited from before it.
    await tx.appUserRole.deleteMany({ where: { userId: id } });
    if (inviteRoles.length) {
      await tx.appUserRole.createMany({
        data: inviteRoles.map((role) => ({ userId: id, role })),
      });
    }
    await recordEvent(tx, 'user_invitation', invitation.id, 'invitation_accepted', invitation.email, {
      userId: id,
      roles: inviteRoles,
    });
    return id;
  });

  const user = await db().appUser.findUnique({ where: { id: userId } });
  res.json(await issue(user!));
}
