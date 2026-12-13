import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { db, type Queryable } from './db.ts';

const migrationsDir = new URL('../migrations/', import.meta.url);

export async function migrate(database: Queryable = db()): Promise<string[]> {
  await database.exec(`
    create table if not exists schema_migration (
      id         text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  const files = (await readdir(migrationsDir))
    .filter((name) => name.endsWith('.sql'))
    .sort();

  const applied = new Set(
    (await database.query<{ id: string }>('select id from schema_migration')).rows.map((row) => row.id),
  );

  const ran: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(new URL(file, migrationsDir), 'utf8');
    await database.exec(sql);
    await database.query('insert into schema_migration (id) values ($1)', [file]);
    ran.push(file);
  }
  return ran;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const ran = await migrate();
  console.log(ran.length ? `applied: ${ran.join(', ')}` : 'already up to date');
}
