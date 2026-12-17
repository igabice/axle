import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaPGlite } from 'pglite-prisma-adapter';
import { pagination } from 'prisma-extension-pagination';
import { config } from './config.ts';
import { PrismaClient } from './generated/prisma/client.ts';

let pglite: PGlite | null = null;

/**
 * The embedded Postgres used when DATABASE_URL is unset. Migrations and the
 * API share this one instance so the socket server they open for the Prisma
 * CLI talks to the same data directory.
 */
export function pgliteInstance(): PGlite {
  if (!pglite) {
    mkdirSync(config.dataDir, { recursive: true });
    pglite = new PGlite(config.dataDir);
  }
  return pglite;
}

function createClient() {
  const adapter = config.databaseUrl
    ? new PrismaPg({ connectionString: config.databaseUrl })
    : new PrismaPGlite(pgliteInstance());
  return new PrismaClient({ adapter }).$extends(pagination());
}

export type DbClient = ReturnType<typeof createClient>;

/**
 * What a helper needs to run model queries: the model delegates only. Both the
 * extended client and a transaction client satisfy this, without tying callers
 * to a client lifecycle method.
 */
export type Db = Pick<
  DbClient,
  | 'appUser'
  | 'appRole'
  | 'appUserRole'
  | 'appRolePermission'
  | 'device'
  | 'userInvitation'
  | 'axle'
  | 'inspectionTemplate'
  | 'inspectionSession'
  | 'sessionUnit'
  | 'measurement'
  | 'sessionSignature'
  | 'sessionAttachment'
  | 'nonconformance'
  | 'toolChange'
  | 'checkEvent'
  | 'recordEvent'
>;

let instance: DbClient | null = null;

/**
 * Production: a real Postgres via DATABASE_URL.
 * Local dev and tests: PGlite, which is Postgres itself compiled to WASM —
 * same SQL, same types, no server to install.
 *
 * The client carries the pagination extension, so any model can use
 * `.paginate({...}).withPages({...})` for page-number pagination.
 */
export function db(): DbClient {
  if (!instance) instance = createClient();
  return instance;
}

export async function closeDb(): Promise<void> {
  if (instance) {
    await instance.$disconnect();
    instance = null;
  }
  if (pglite) {
    await pglite.close();
    pglite = null;
  }
}
