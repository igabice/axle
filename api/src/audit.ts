import type { Db } from './db.ts';
import type { Prisma } from './generated/prisma/client.ts';

/**
 * One append-only trail for everything that matters: sheets, and the people
 * and roles that grant access to them. The actor is a name, never a token, so
 * the entry still reads correctly after an account is disabled.
 */
export async function recordEvent(
  database: Db,
  entity: string,
  entityId: string,
  action: string,
  actor: string | undefined,
  payload?: unknown,
): Promise<void> {
  await database.recordEvent.create({
    data: {
      entity,
      entityId,
      action,
      actor: actor ?? null,
      payload: payload === undefined ? undefined : (payload as Prisma.InputJsonValue),
    },
  });
}
