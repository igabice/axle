import { Router } from 'express';
import { db } from '../db.ts';
import {
  hashInviteToken,
  hashSecret,
  permissionsOf,
  requireAuth,
  signToken,
  verifySecret,
  type UserRole,
} from '../auth.ts';
import { recordEvent } from '../audit.ts';
import { asString, HttpError } from '../http.ts';

export const authRouter = Router();

interface UserRow {
  id: string;
  display_name: string;
  email: string | null;
  pin_hash: string | null;
  password_hash: string | null;
  is_active: boolean;
}

async function rolesOf(userId: string): Promise<UserRole[]> {
  const { rows } = await db().query<{ role: UserRole }>(
    'select role from app_user_role where user_id = $1',
    [userId],
  );
  return rows.map((row) => row.role);
}

async function issue(user: UserRow) {
  const roles = await rolesOf(user.id);
  if (!roles.length) throw new HttpError(403, 'this account has no role assigned');
  await db().query('update app_user set last_login_at = now() where id = $1', [user.id]);
  // Permissions travel with the sign-in so the web shell can hide what the
  // account cannot use. The API still checks every one of them per request.
  const permissions = await permissionsOf(user.id);
  return {
    token: signToken({ id: user.id, name: user.display_name, roles }),
    user: { id: user.id, name: user.display_name, email: user.email ?? null, roles, permissions },
  };
}

/**
 * Floor login: badge + PIN, only from an enrolled device.
 * A full password at a lathe ends up written on the machine, so the trade is a
 * short PIN, bound to a device the shop controls, rate-limited by the client.
 */
authRouter.post('/pin', async (req, res) => {
  const badge = asString(req.body?.badge, 'badge', 40);
  const pin = asString(req.body?.pin, 'pin', 20);
  const deviceUid = asString(req.body?.deviceId, 'deviceId', 120);

  const device = await db().query<{ id: string }>(
    'select id from device where device_uid = $1 and is_active',
    [deviceUid],
  );
  if (!device.rows[0]) throw new HttpError(403, 'this device is not enrolled');

  const { rows } = await db().query<UserRow>(
    'select * from app_user where badge = $1 and is_active',
    [badge],
  );
  const user = rows[0];
  if (!user || !verifySecret(pin, user.pin_hash)) {
    throw new HttpError(401, 'badge or PIN is incorrect');
  }

  await db().query('update device set last_seen_at = now() where id = $1', [device.rows[0].id]);
  res.json(await issue(user));
});

/** Office login: email + password. Replaced by SSO if the shop has Entra/AD. */
authRouter.post('/login', async (req, res) => {
  const email = asString(req.body?.email, 'email', 200).toLowerCase();
  const password = asString(req.body?.password, 'password', 200);

  const { rows } = await db().query<UserRow>(
    'select * from app_user where lower(email) = $1 and is_active',
    [email],
  );
  const user = rows[0];
  if (!user || !verifySecret(password, user.password_hash)) {
    throw new HttpError(401, 'email or password is incorrect');
  }
  res.json(await issue(user));
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const permissions = await permissionsOf(req.user!.id);
  const { rows } = await db().query<{ email: string | null }>(
    'select email from app_user where id = $1',
    [req.user!.id],
  );
  res.json({ user: { ...req.user, email: rows[0]?.email ?? null, permissions } });
});

/**
 * Changing your own office password needs the current one. A floor account
 * has no password, so it is refused with a clear message.
 */
authRouter.post('/change-password', requireAuth, async (req, res) => {
  const currentPassword = asString(req.body?.currentPassword, 'currentPassword', 200);
  const newPassword = asString(req.body?.newPassword, 'newPassword', 200);
  if (newPassword.length < 10) throw new HttpError(400, 'choose a password of at least 10 characters');

  const { rows } = await db().query<UserRow>('select * from app_user where id = $1', [req.user!.id]);
  const user = rows[0];
  if (!user || !user.password_hash) throw new HttpError(400, 'this account has no password sign-in');
  if (!verifySecret(currentPassword, user.password_hash)) {
    throw new HttpError(400, 'the current password is incorrect');
  }
  if (currentPassword === newPassword) {
    throw new HttpError(400, 'choose a password different from the current one');
  }

  await db().query('update app_user set password_hash = $1 where id = $2', [
    hashSecret(newPassword),
    user.id,
  ]);
  await recordEvent(db(), 'app_user', user.id, 'user_password_changed', user.display_name, {
    self: true,
  });
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

/** What the invitee is being offered, so the page can name the roles. */
authRouter.get('/invitation/:token', async (req, res) => {
  const token = typeof req.params.token === 'string' ? req.params.token : '';
  const { rows } = await db().query<{
    email: string;
    display_name: string;
    roles: UserRole[];
    expires_at: string;
  }>(
    `select email, display_name, roles, expires_at
       from user_invitation
      where token_hash = $1 and accepted_at is null and revoked_at is null and expires_at > now()`,
    [hashInviteToken(token)],
  );
  const invitation = rows[0];
  if (!invitation) throw new HttpError(404, 'this invitation has expired or was already used');
  res.json({
    email: invitation.email,
    name: invitation.display_name,
    roles: invitation.roles,
    expiresAt: invitation.expires_at,
  });
});

/**
 * Redeeming an invitation is the only way an office account is created without
 * an admin knowing its password. The token dies the moment it is used.
 */
authRouter.post('/accept-invite', async (req, res) => {
  const token = asString(req.body?.token, 'token', 400);
  const password = asString(req.body?.password, 'password', 200);
  if (password.length < 10) throw new HttpError(400, 'choose a password of at least 10 characters');

  const userId = await db().transaction(async (tx) => {
    const { rows } = await tx.query<{
      id: string;
      email: string;
      display_name: string;
      badge: string | null;
      roles: UserRole[];
    }>(
      `select id, email, display_name, badge, roles
         from user_invitation
        where token_hash = $1 and accepted_at is null and revoked_at is null and expires_at > now()
        for update`,
      [hashInviteToken(token)],
    );
    const invitation = rows[0];
    if (!invitation) throw new HttpError(404, 'this invitation has expired or was already used');

    const existing = await tx.query<UserRow>('select * from app_user where lower(email) = lower($1)', [
      invitation.email,
    ]);
    // A badge on the invitation is a floor login, so it must still be free.
    if (invitation.badge) {
      const taken = await tx.query('select id from app_user where badge = $1', [invitation.badge]);
      if (taken.rows[0]) throw new HttpError(409, `badge ${invitation.badge} is already assigned`);
    }

    let id: string;
    if (existing.rows[0]) {
      if (existing.rows[0].is_active) throw new HttpError(409, 'an account already uses this email');
      id = existing.rows[0].id;
      await tx.query(
        `update app_user
            set password_hash = $1, is_active = true, last_login_at = now(),
                badge = coalesce($2, badge)
          where id = $3`,
        [hashSecret(password), invitation.badge, id],
      );
    } else {
      const inserted = await tx.query<{ id: string }>(
        `insert into app_user (email, display_name, badge, password_hash, last_login_at)
         values ($1, $2, $3, $4, now()) returning id`,
        [invitation.email, invitation.display_name, invitation.badge, hashSecret(password)],
      );
      id = inserted.rows[0]!.id;
    }

    // The invitation names the access; nothing is inherited from before it.
    await tx.query('delete from app_user_role where user_id = $1', [id]);
    for (const role of invitation.roles) {
      await tx.query('insert into app_user_role (user_id, role) values ($1, $2)', [id, role]);
    }
    await tx.query('update user_invitation set accepted_at = now() where id = $1', [invitation.id]);
    await tx.query(
      `insert into record_event (entity, entity_id, action, actor, payload)
       values ('user_invitation', $1, 'invitation_accepted', $2, $3)`,
      [invitation.id, invitation.email, JSON.stringify({ userId: id, roles: invitation.roles })],
    );
    return id;
  });

  const { rows } = await db().query<UserRow>('select * from app_user where id = $1', [userId]);
  res.json(await issue(rows[0]!));
});
