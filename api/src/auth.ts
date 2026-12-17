import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config.ts';
import { db, type Db } from './db.ts';
import type { PermissionKey } from './permissions.ts';
import type { UserRole } from './templates/types.ts';

export type { UserRole };

export interface AuthUser {
  id: string;
  name: string;
  roles: UserRole[];
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const SCRYPT_KEYLEN = 32;

export function hashSecret(secret: string): string {
  const salt = randomBytes(16).toString('hex');
  const key = scryptSync(secret, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${key}`;
}

/** An invitation link carries this token once; only its hash is stored. */
export function createInviteToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function verifySecret(secret: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const [algorithm, salt, key] = stored.split('$');
  if (algorithm !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'hex');
  const actual = scryptSync(secret, salt, SCRYPT_KEYLEN);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

export function signToken(user: AuthUser): string {
  const payload = {
    sub: user.id,
    name: user.name,
    roles: user.roles,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + config.tokenTtlSeconds,
  };
  const body = b64url(JSON.stringify(payload));
  const signature = createHmac('sha256', config.authSecret).update(body).digest('base64url');
  return `${body}.${signature}`;
}

export function verifyToken(token: string | undefined): AuthUser | null {
  if (!token) return null;
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;
  const expected = createHmac('sha256', config.authSecret).update(body).digest('base64url');
  if (expected.length !== signature.length) return null;
  if (!timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      sub: string;
      name: string;
      roles: UserRole[];
      exp: number;
    };
    if (payload.exp * 1000 < Date.now()) return null;
    return { id: payload.sub, name: payload.name, roles: payload.roles };
  } catch {
    return null;
  }
}

function bearer(req: Request): string | undefined {
  const header = req.header('authorization') ?? '';
  return header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : undefined;
}

/**
 * A valid token is not permission to keep working after the account is
 * disabled. The account is read on every request, so switching someone off in
 * the admin screen stops the session it already holds rather than waiting for
 * the token to expire.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = verifyToken(bearer(req));
  if (!user) {
    res.status(401).json({ error: 'authentication required' });
    return;
  }
  try {
    const row = await db().appUser.findUnique({
      where: { id: user.id },
      select: {
        isActive: true,
        displayName: true,
        userRoles: { select: { role: true } },
      },
    });
    if (!row || !row.isActive) {
      res.status(401).json({ error: 'this account is no longer active' });
      return;
    }
    // Roles are read on every request too, so a role change made in the admin
    // screen takes effect on the next request rather than on the next sign-in.
    req.user = {
      id: user.id,
      name: row.displayName,
      roles: row.userRoles.map((entry) => entry.role as UserRole),
    };
  } catch (error) {
    next(error);
    return;
  }
  next();
}

/**
 * What this account can do right now, read from the roles it holds.
 *
 * The token carries roles, not permissions, so a role edited in the admin
 * screen takes effect on the next request rather than on the next sign-in.
 */
export async function permissionsOf(userId: string, database: Db = db()): Promise<string[]> {
  const rows = await database.appRolePermission.findMany({
    where: {
      roleRef: {
        userRoles: {
          some: {
            userId,
            user: { isActive: true },
          },
        },
      },
    },
    select: { permissionKey: true },
    distinct: ['permissionKey'],
  });
  return rows.map((row) => row.permissionKey);
}

/**
 * Guards a route with one of the permissions listed. Any one is enough —
 * a reviewer with `sheets.sign` does not also need `sheets.enter`.
 */
export function requirePermission(...needed: PermissionKey[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'authentication required' });
      return;
    }
    try {
      const held = new Set(await permissionsOf(req.user.id));
      if (!needed.some((permission) => held.has(permission))) {
        res.status(403).json({ error: `requires one of: ${needed.join(', ')}` });
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
