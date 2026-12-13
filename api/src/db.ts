import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { config } from './config.ts';

export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
}

export type Db = Queryable;

function pgQueryable(pool: pg.Pool): Queryable {
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      const res = await pool.query(sql, params as unknown[]);
      return { rows: res.rows as T[] };
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async transaction<T>(fn: (tx: Queryable) => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const tx: Queryable = {
          async query<R>(sql: string, params: unknown[] = []) {
            const res = await client.query(sql, params as unknown[]);
            return { rows: res.rows as R[] };
          },
          async exec(sql: string) {
            await client.query(sql);
          },
          transaction() {
            throw new Error('nested transactions are not supported');
          },
        };
        const result = await fn(tx);
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

function pgliteQueryable(db: PGlite): Queryable {
  const q: Queryable = {
    async query<T>(sql: string, params: unknown[] = []) {
      const res = await db.query(sql, params as unknown[]);
      return { rows: res.rows as T[] };
    },
    async exec(sql: string) {
      await db.exec(sql);
    },
    async transaction<T>(fn: (tx: Queryable) => Promise<T>) {
      return db.transaction(async (tx) =>
        fn({
          async query<R>(sql: string, params: unknown[] = []) {
            const res = await tx.query(sql, params as unknown[]);
            return { rows: res.rows as R[] };
          },
          async exec(sql: string) {
            await tx.exec(sql);
          },
          transaction() {
            throw new Error('nested transactions are not supported');
          },
        }),
      );
    },
  };
  return q;
}

let instance: Queryable | null = null;

/**
 * Production: a real Postgres via DATABASE_URL.
 * Local dev and tests: PGlite, which is Postgres itself compiled to WASM —
 * same SQL, same types, no server to install.
 */
export function db(): Queryable {
  if (instance) return instance;
  if (config.databaseUrl) {
    instance = pgQueryable(new pg.Pool({ connectionString: config.databaseUrl }));
  } else {
    mkdirSync(config.dataDir, { recursive: true });
    instance = pgliteQueryable(new PGlite(config.dataDir));
  }
  return instance;
}

export async function closeDb(): Promise<void> {
  instance = null;
}
