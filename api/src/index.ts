import { createApp } from './app.ts';
import { config } from './config.ts';
import { db } from './db.ts';
import { migrate } from './migrate.ts';
import { loadTemplateFiles, upsertTemplate } from './templates/loader.ts';

const applied = await migrate();
if (applied.length) console.log(`[api] migrations applied: ${applied.join(', ')}`);

// The template files are the controlled documents; loading them on boot keeps
// a fresh environment correct without a manual step.
for (const def of await loadTemplateFiles()) {
  await upsertTemplate(db(), def);
}

const app = createApp();
app.listen(config.port, config.host, () => {
  console.log(`[api] listening on ${config.host}:${config.port}`);
  console.log(`[api] database: ${config.databaseUrl ? 'postgres' : `pglite (${config.dataDir})`}`);
});
