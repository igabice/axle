import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, requirePermission } from '../auth.ts';
import { notFound, param } from '../http.ts';
import { PERMISSION } from '../permissions.ts';
import { latestTemplate, loadTemplateFiles, upsertTemplate } from '../templates/loader.ts';

export const templatesRouter = Router();

templatesRouter.get('/', requireAuth, async (_req, res) => {
  const { rows } = await db().query(
    `select id, template_key, document_number, document_revision, title,
            axle_class, axle_size, effective_from, retired_at
       from inspection_template
      order by template_key, effective_from desc`,
  );
  res.json({ templates: rows });
});

templatesRouter.get('/:key', requireAuth, async (req, res) => {
  const key = param(req, 'key');
  const row = await latestTemplate(db(), key);
  if (!row) throw notFound(`no template with key ${key}`);
  res.json({ template: row });
});

/** Re-reads src/templates/*.template.json and upserts them. Needs templates.manage. */
templatesRouter.post('/reload', requireAuth, requirePermission(PERMISSION.templatesManage), async (_req, res) => {
  const defs = await loadTemplateFiles();
  const loaded = [];
  for (const def of defs) loaded.push(await upsertTemplate(db(), def));
  res.json({
    loaded: loaded.map((row) => ({
      key: row.template_key,
      document: row.document_number,
      revision: row.document_revision,
      id: row.id,
    })),
  });
});
