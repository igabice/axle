import type { Queryable } from './db.ts';

/**
 * One append-only trail for everything that matters: sheets, and the people
 * and roles that grant access to them. The actor is a name, never a token, so
 * the entry still reads correctly after an account is disabled.
 */
export async function recordEvent(
  database: Queryable,
  entity: string,
  entityId: string,
  action: string,
  actor: string | undefined,
  payload?: unknown,
): Promise<void> {
  await database.query(
    `insert into record_event (entity, entity_id, action, actor, payload)
     values ($1, $2, $3, $4, $5)`,
    [entity, entityId, action, actor ?? null, payload === undefined ? null : JSON.stringify(payload)],
  );
}
