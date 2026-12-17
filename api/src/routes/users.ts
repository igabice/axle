import { Router } from 'express';
import { db, type Queryable } from '../db.ts';
import { recordEvent } from '../audit.ts';
import {
  createInviteToken,
  hashInviteToken,
  hashSecret,
  requireAuth,
  requirePermission,
} from '../auth.ts';
import { config } from '../config.ts';
import { emailService } from '../email/index.ts';
import { renderInvitationEmail } from '../email/templates/invitation.ts';
import { asString, badRequest, conflict, notFound, param } from '../http.ts';
import { PERMISSION } from '../permissions.ts';
import type { UserRole } from '../templates/types.ts';

export const usersRouter = Router();

// People are the keys to every other door, so only a user manager holds them.
usersRouter.use(requireAuth, requirePermission(PERMISSION.usersManage));

const INVITE_TTL_DAYS = 7;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface UserRecord {
  id: string;
  display_name: string;
  email: string | null;
  badge: string | null;
  pin_hash: string | null;
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
  roles: UserRole[];
}

function mapUser(row: UserRecord) {
  return {
    id: row.id,
    name: row.display_name,
    email: row.email,
    badge: row.badge,
    hasPin: row.pin_hash !== null,
    active: row.is_active,
    roles: row.roles,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

const USER_SELECT = `
  select u.id, u.display_name, u.email, u.badge, u.pin_hash, u.is_active, u.created_at, u.last_login_at,
         coalesce(
           jsonb_agg(r.role order by r.role) filter (where r.role is not null),
           '[]'::jsonb
         ) as roles
    from app_user u
    left join app_user_role r on r.user_id = u.id
`;

async function loadUser(database: Queryable, id: string): Promise<UserRecord | undefined> {
  const { rows } = await database.query<UserRecord>(`${USER_SELECT} where u.id = $1 group by u.id`, [id]);
  return rows[0];
}

/**
 * A role set from the client: de-duplicated, all existing, never empty.
 * Role keys are rows now, so this checks the table rather than a constant.
 */
async function readRoles(database: Queryable, value: unknown): Promise<UserRole[]> {
  if (!Array.isArray(value) || value.length === 0) badRequest('at least one role is required');
  const keys = [
    ...new Set(value.map((entry) => (typeof entry === 'string' ? entry.trim() : '')).filter(Boolean)),
  ];
  if (!keys.length) badRequest('at least one role is required');
  if (keys.some((key) => !/^[a-z][a-z0-9_]{1,39}$/.test(key))) badRequest('roles must be role keys');

  const { rows } = await database.query<{ key: string }>(
    'select key from app_role where key = any($1::text[])',
    [keys],
  );
  const known = new Set(rows.map((row) => row.key));
  const missing = keys.filter((key) => !known.has(key));
  if (missing.length) badRequest(`unknown role: ${missing.join(', ')}`);
  return keys;
}

usersRouter.get('/users', async (_req, res) => {
  const { rows } = await db().query<UserRecord>(
    `${USER_SELECT} group by u.id order by u.is_active desc, u.display_name`,
  );
  res.json({ users: rows.map(mapUser) });
});

/**
 * Direct account creation: no invitation and no email. A user manager types
 * the first credentials here — email + password for office sign-in, badge +
 * PIN for the floor tablet, or both. The account is active at once.
 */
usersRouter.post('/users', async (req, res) => {
  const database = db();
  const body = req.body ?? {};
  const name = asString(body.name, 'name', 120);
  const roles = await readRoles(database, body.roles);

  const emailRaw = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const email = emailRaw === '' ? null : emailRaw;
  if (email && !EMAIL_PATTERN.test(email)) badRequest('email is not an email address');

  const badgeRaw = typeof body.badge === 'string' ? body.badge.trim() : '';
  const badge = badgeRaw === '' ? null : badgeRaw.toUpperCase();
  if (badge && badge.length > 40) badRequest('badge is too long');

  const password = typeof body.password === 'string' ? body.password : '';
  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

  if (!email && !badge) badRequest('give an email for office sign-in, a badge for floor sign-in, or both');
  if (email && !password) badRequest('a password is required for office sign-in');
  if (password && !email) badRequest('an email is required for password sign-in');
  if (badge && !pin) badRequest('a PIN is required for floor sign-in');
  if (pin && !badge) badRequest('a badge is required for floor PIN sign-in');
  if (password && password.length < 10) badRequest('choose a password of at least 10 characters');
  if (pin && !/^\d{4,12}$/.test(pin)) badRequest('a PIN is 4 to 12 digits');

  if (email) {
    const taken = await database.query('select id from app_user where lower(email) = $1', [email]);
    if (taken.rows[0]) conflict('an account already uses this email');
  }
  if (badge) {
    const taken = await database.query('select id from app_user where badge = $1', [badge]);
    if (taken.rows[0]) conflict(`badge ${badge} is already assigned`);
  }

  const id = await database.transaction(async (tx) => {
    const inserted = await tx.query<{ id: string }>(
      `insert into app_user (badge, email, display_name, pin_hash, password_hash)
       values ($1, $2, $3, $4, $5) returning id`,
      [
        badge,
        email,
        name,
        pin ? hashSecret(pin) : null,
        password ? hashSecret(password) : null,
      ],
    );
    const userId = inserted.rows[0]!.id;
    for (const role of roles) {
      await tx.query('insert into app_user_role (user_id, role) values ($1, $2)', [userId, role]);
    }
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
});

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface UserSessionRow {
  id: string;
  session_date: string;
  status: 'open' | 'submitted' | 'signed' | 'void';
  shift: string | null;
  wheelset_size: 'R' | 'OS' | null;
  started_at: string;
  submitted_at: string | null;
  signed_at: string | null;
  document_number: string;
  document_revision: string;
  unit_count: number;
  reject_count: number;
}

/**
 * One account plus what it has done: the sheets it opened, the totals those
 * sheets make up, and the audit trail of changes made to the account itself.
 */
usersRouter.get('/users/:id', async (req, res) => {
  const database = db();
  const id = param(req, 'id');
  if (!UUID_PATTERN.test(id)) notFound('no user with that id');
  const user = await loadUser(database, id);
  if (!user) notFound('no user with that id');

  const { rows: records } = await database.query<UserSessionRow>(
    `select s.id, s.session_date, s.status, s.shift, s.wheelset_size,
            s.started_at, s.submitted_at, s.signed_at,
            t.document_number, t.document_revision,
            (select count(*)::int from session_unit u where u.session_id = s.id) as unit_count,
            (select count(*)::int from session_unit u
              where u.session_id = s.id and u.verdict = 'rej') as reject_count
       from inspection_session s
       join inspection_template t on t.id = s.template_id
      where s.opened_by = $1
      order by s.session_date desc, s.started_at desc
      limit 50`,
    [id],
  );

  const { rows: totals } = await database.query<{
    records: number;
    signed: number;
    submitted: number;
    open: number;
    voids: number;
    axles: number;
    rejects: number;
  }>(
    `select count(*)::int as records,
            count(*) filter (where s.status = 'signed')::int as signed,
            count(*) filter (where s.status = 'submitted')::int as submitted,
            count(*) filter (where s.status = 'open')::int as open,
            count(*) filter (where s.status = 'void')::int as voids,
            coalesce(sum((select count(*) from session_unit u where u.session_id = s.id)), 0)::int as axles,
            coalesce(sum((select count(*) from session_unit u
                           where u.session_id = s.id and u.verdict = 'rej')), 0)::int as rejects
       from inspection_session s
      where s.opened_by = $1`,
    [id],
  );

  const { rows: signatureRows } = await database.query<{ n: number }>(
    'select count(*)::int as n from session_signature where user_id = $1',
    [id],
  );

  const { rows: events } = await database.query<{
    id: number;
    action: string;
    actor: string | null;
    payload: unknown;
    occurred_at: string;
  }>(
    `select id, action, actor, payload, occurred_at
       from record_event
      where entity = 'app_user' and entity_id = $1
      order by occurred_at desc
      limit 25`,
    [id],
  );

  const summary = totals[0] ?? {
    records: 0,
    signed: 0,
    submitted: 0,
    open: 0,
    voids: 0,
    axles: 0,
    rejects: 0,
  };

  res.json({
    user: mapUser(user),
    activity: { ...summary, signatures: signatureRows[0]?.n ?? 0 },
    records: records.map((row) => ({
      id: row.id,
      sessionDate: row.session_date,
      status: row.status,
      shift: row.shift,
      wheelsetSize: row.wheelset_size,
      documentNumber: row.document_number,
      documentRevision: row.document_revision,
      unitCount: row.unit_count,
      rejectCount: row.reject_count,
      startedAt: row.started_at,
      submittedAt: row.submitted_at,
      signedAt: row.signed_at,
    })),
    events: events.map((row) => ({
      id: row.id,
      action: row.action,
      actor: row.actor,
      payload: row.payload,
      occurredAt: row.occurred_at,
    })),
  });
});

/** Whether this deployment can actually send mail, and from whom. */
usersRouter.get('/email', (_req, res) => {
  const service = emailService();
  res.json({
    email: {
      provider: service.provider,
      configured: service.configured,
      from: service.from,
      replyTo: service.replyTo ?? null,
    },
  });
});

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

usersRouter.get('/invitations', async (_req, res) => {
  const { rows } = await db().query<{
    id: string;
    email: string;
    display_name: string;
    badge: string | null;
    roles: UserRole[];
    created_at: string;
    expires_at: string;
    invited_by_name: string | null;
  }>(
    `select i.id, i.email, i.display_name, i.badge, i.roles, i.created_at, i.expires_at,
            u.display_name as invited_by_name
       from user_invitation i
       left join app_user u on u.id = i.invited_by
      where i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
      order by i.created_at desc`,
  );
  res.json({
    invitations: rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.display_name,
      badge: row.badge,
      roles: row.roles,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      invitedBy: row.invited_by_name,
    })),
  });
});

/**
 * Creates the invitation and emails the accept link. The link is returned as
 * well, because delivery is not guaranteed: the admin keeps a way to hand it
 * over. Only a hash of the token is stored, so the database cannot mint one.
 */
usersRouter.post('/invitations', async (req, res) => {
  const database = db();
  const email = asString(req.body?.email, 'email', 200).toLowerCase();
  if (!EMAIL_PATTERN.test(email)) badRequest('email is not an email address');
  const name = asString(req.body?.name, 'name', 120);
  const roles = await readRoles(database, req.body?.roles);
  const badgeRaw = req.body?.badge;
  const badge =
    badgeRaw === undefined || badgeRaw === null || badgeRaw === ''
      ? null
      : asString(badgeRaw, 'badge', 40).toUpperCase();

  const account = await database.query('select id, is_active from app_user where lower(email) = $1', [email]);
  if (account.rows[0]) conflict('an account already uses this email');

  if (badge) {
    const taken = await database.query('select id from app_user where badge = $1', [badge]);
    if (taken.rows[0]) conflict(`badge ${badge} is already assigned`);
  }

  const pending = await database.query(
    `select id from user_invitation
      where lower(email) = $1 and accepted_at is null and revoked_at is null`,
    [email],
  );
  if (pending.rows[0]) conflict('an invitation is already pending for this email');

  const token = createInviteToken();
  const { rows } = await database.query<{
    id: string;
    email: string;
    display_name: string;
    badge: string | null;
    roles: UserRole[];
    created_at: string;
    expires_at: string;
  }>(
    `insert into user_invitation (email, display_name, badge, roles, token_hash, invited_by, expires_at)
     values ($1, $2, $3, $4::jsonb, $5, $6, now() + ($7 || ' days')::interval)
     returning id, email, display_name, badge, roles, created_at, expires_at`,
    [email, name, badge, JSON.stringify(roles), hashInviteToken(token), req.user?.id ?? null, String(INVITE_TTL_DAYS)],
  );
  const invitation = rows[0]!;

  await recordEvent(database, 'app_user', invitation.id, 'user_invited', req.user?.name, {
    email,
    roles,
    badge,
  });

  const acceptPath = `/invite/${token}`;
  const acceptUrl = `${config.appUrl}${acceptPath}`;
  const labels = await database.query<{ label: string }>(
    'select label from app_role where key = any($1::text[]) order by label',
    [roles],
  );

  const rendered = renderInvitationEmail({
    name,
    email,
    invitedBy: req.user?.name,
    roleLabels: labels.rows.map((row) => row.label),
    acceptUrl,
    expiresAt: invitation.expires_at,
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
      name: invitation.display_name,
      badge: invitation.badge,
      roles: invitation.roles,
      createdAt: invitation.created_at,
      expiresAt: invitation.expires_at,
    },
    acceptPath,
    acceptUrl,
    email: delivery,
  });
});

usersRouter.delete('/invitations/:id', async (req, res) => {
  const database = db();
  const id = param(req, 'id');
  const { rows } = await database.query<{ email: string }>(
    `update user_invitation set revoked_at = now()
      where id = $1 and accepted_at is null and revoked_at is null
      returning email`,
    [id],
  );
  if (!rows[0]) notFound('no pending invitation with that id');
  await recordEvent(database, 'user_invitation', id, 'invitation_revoked', req.user?.name, {
    email: rows[0].email,
  });
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

usersRouter.patch('/users/:id', async (req, res) => {
  const database = db();
  const id = param(req, 'id');
  const current = await loadUser(database, id);
  if (!current) notFound('no user with that id');

  const body = req.body ?? {};
  const hasRoles = body.roles !== undefined;
  const hasActive = body.isActive !== undefined;
  const hasName = body.name !== undefined;
  const hasPin = body.pin !== undefined;
  const hasPassword = body.password !== undefined;
  if (!hasRoles && !hasActive && !hasName && !hasPin && !hasPassword) {
    badRequest('send roles, isActive, name, pin or password');
  }

  const roles = hasRoles ? await readRoles(database, body.roles) : null;

  // The guard is about capability, not a role's name: whatever set of roles you
  // hand yourself, one of them must still let you manage people.
  if (roles && id === req.user?.id) {
    const { rows } = await database.query<{ ok: boolean }>(
      `select exists(
         select 1 from app_role_permission
          where role_key = any($1::text[]) and permission_key = $2
       ) as ok`,
      [roles, PERMISSION.usersManage],
    );
    if (!rows[0]?.ok) badRequest('you cannot remove your own ability to manage people');
  }

  const isActive = hasActive ? body.isActive === true || body.isActive === 'true' : null;
  if (isActive === false && id === req.user?.id) badRequest('you cannot deactivate your own account');

  // The floor PIN is short by design, so it is only ever set here, by an
  // administrator, and only for an account that has a badge to type first.
  const pin = hasPin ? asString(body.pin, 'pin', 20) : null;
  if (pin !== null) {
    if (!/^\d{4,12}$/.test(pin)) badRequest('a PIN is 4 to 12 digits');
    if (!current.badge) badRequest('give the account a badge before setting a floor PIN');
  }

  // A manager may reset a forgotten office password. The audit trail records
  // who reset it, never the password itself.
  const password = hasPassword ? asString(body.password, 'password', 200) : null;
  if (password !== null) {
    if (password.length < 10) badRequest('choose a password of at least 10 characters');
    if (!current.email) badRequest('give the account an email before setting a password');
  }

  await database.transaction(async (tx) => {
    if (hasName) {
      const name = asString(body.name, 'name', 120);
      await tx.query('update app_user set display_name = $1 where id = $2', [name, id]);
    }
    if (isActive !== null) {
      await tx.query('update app_user set is_active = $1 where id = $2', [isActive, id]);
    }
    if (roles) {
      await tx.query('delete from app_user_role where user_id = $1', [id]);
      for (const role of roles) {
        await tx.query('insert into app_user_role (user_id, role) values ($1, $2)', [id, role]);
      }
      await recordEvent(tx, 'app_user', id, 'user_roles_changed', req.user?.name, {
        before: current.roles,
        after: roles,
      });
    }
    if (isActive !== null && isActive !== current.is_active) {
      await recordEvent(tx, 'app_user', id, isActive ? 'user_activated' : 'user_deactivated', req.user?.name, {
        email: current.email,
        badge: current.badge,
      });
    }
    if (pin !== null) {
      await tx.query('update app_user set pin_hash = $1 where id = $2', [hashSecret(pin), id]);
      await recordEvent(tx, 'app_user', id, 'user_pin_set', req.user?.name, { badge: current.badge });
    }
    if (password !== null) {
      await tx.query('update app_user set password_hash = $1 where id = $2', [
        hashSecret(password),
        id,
      ]);
      await recordEvent(tx, 'app_user', id, 'user_password_reset', req.user?.name, {
        email: current.email,
      });
    }
  });

  const updated = await loadUser(database, id);
  res.json({ user: mapUser(updated!) });
});
