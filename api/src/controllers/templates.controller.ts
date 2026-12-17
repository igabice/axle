import type { Request, Response } from 'express';
import { db } from '../db.ts';
import { notFound, param } from '../http.ts';
import { latestTemplate, loadTemplateFiles, upsertTemplate } from '../templates/loader.ts';

export async function listTemplates(_req: Request, res: Response) {
  const rows = await db().inspectionTemplate.findMany({
    orderBy: [{ templateKey: 'asc' }, { effectiveFrom: 'desc' }],
    select: {
      id: true,
      templateKey: true,
      documentNumber: true,
      documentRevision: true,
      title: true,
      axleClass: true,
      axleSize: true,
      effectiveFrom: true,
      retiredAt: true,
    },
  });
  res.json({
    templates: rows.map((row) => ({
      id: row.id,
      template_key: row.templateKey,
      document_number: row.documentNumber,
      document_revision: row.documentRevision,
      title: row.title,
      axle_class: row.axleClass,
      axle_size: row.axleSize,
      effective_from: row.effectiveFrom,
      retired_at: row.retiredAt,
    })),
  });
}

export async function getTemplate(req: Request, res: Response) {
  const key = param(req, 'key');
  const row = await latestTemplate(db(), key);
  if (!row) throw notFound(`no template with key ${key}`);
  res.json({ template: row });
}

/** Re-reads src/templates/*.template.json and upserts them. Needs templates.manage. */
export async function reloadTemplates(_req: Request, res: Response) {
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
}
