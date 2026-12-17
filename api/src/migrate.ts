import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import pg from 'pg';
import { config } from './config.ts';
import { closeDb, pgliteInstance } from './db.ts';

const apiRoot = fileURLToPath(new URL('..', import.meta.url));
const prismaBin = fileURLToPath(new URL('../node_modules/prisma/build/index.js', import.meta.url));

/**
 * Databases created before Prisma recorded their migrations in
 * `schema_migration`. Each old SQL file maps to the Prisma migration folder
 * that carries the same SQL.
 */
const LEGACY_MIGRATIONS: Record<string, string> = {
  '001_init.sql': '20250101000001_001_init',
  '002_identity_and_checks.sql': '20250101000002_002_identity_and_checks',
  '003_access_management.sql': '20250101000003_003_access_management',
  '004_roles_permissions.sql': '20250101000004_004_roles_permissions',
  '005_permissions_are_code.sql': '20250101000005_005_permissions_are_code',
  '006_quality_manages_users.sql': '20250101000006_006_quality_manages_users',
};

function runPrisma(args: string[], databaseUrl: string): Promise<{ code: number; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [prismaBin, ...args], {
      cwd: apiRoot,
      env: { ...process.env, DATABASE_URL: databaseUrl },
    });
    let output = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code: code ?? 1, output }));
  });
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

/**
 * Marks old SQL migrations as applied when a database was built before this
 * project used Prisma. A fresh database has neither table, so it is left
 * alone and the normal deploy applies every migration.
 */
async function baselineLegacy(databaseUrl: string): Promise<void> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  let legacyIds: string[] = [];
  try {
    const { rows } = await client.query<{ legacy: string | null; modern: string | null }>(
      `select to_regclass('public.schema_migration')::text as legacy,
              to_regclass('public._prisma_migrations')::text as modern`,
    );
    if (!rows[0]?.legacy || rows[0].modern) return;
    const existing = await client.query<{ id: string }>('select id from schema_migration');
    legacyIds = existing.rows.map((row) => row.id);
  } finally {
    await client.end();
  }
  for (const id of legacyIds) {
    const migration = LEGACY_MIGRATIONS[id];
    if (!migration) continue;
    const result = await runPrisma(['migrate', 'resolve', '--applied', migration], databaseUrl);
    if (result.code !== 0) {
      throw new Error(`prisma migrate resolve failed for ${migration}:\n${result.output}`);
    }
  }
}

/**
 * Applies pending Prisma migrations with `prisma migrate deploy`.
 *
 * With DATABASE_URL this talks to that Postgres directly. Without it, a
 * short-lived socket server exposes the shared PGlite database to the CLI
 * over the Postgres wire protocol, then stops.
 */
export async function migrate(): Promise<string[]> {
  let databaseUrl = config.databaseUrl;
  let socketServer: PGLiteSocketServer | null = null;
  if (!databaseUrl) {
    const port = await freePort();
    socketServer = new PGLiteSocketServer({
      db: pgliteInstance(),
      port,
      host: '127.0.0.1',
    });
    await socketServer.start();
    databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`;
  }

  try {
    await baselineLegacy(databaseUrl);
    const result = await runPrisma(['migrate', 'deploy'], databaseUrl);
    if (result.code !== 0) {
      throw new Error(`prisma migrate deploy failed:\n${result.output}`);
    }
    return [...result.output.matchAll(/Applying migration `([^`]+)`/g)].map((match) => match[1]!);
  } finally {
    if (socketServer) await socketServer.stop();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const ran = await migrate();
    console.log(ran.length ? `applied: ${ran.join(', ')}` : 'already up to date');
  } finally {
    await closeDb();
  }
}
