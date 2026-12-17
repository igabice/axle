import { readdir, readFile } from 'node:fs/promises';
import type { Db } from '../db.ts';
import type { Prisma } from '../generated/prisma/client.ts';
import type { TemplateDefinition } from './types.ts';
import { validateTemplate } from './validator.ts';

/** Templates live beside this file: src/templates/*.template.json */
const templatesDir = new URL('./', import.meta.url);

export async function loadTemplateFiles(): Promise<TemplateDefinition[]> {
  const files = (await readdir(templatesDir)).filter((name) => name.endsWith('.template.json')).sort();
  const defs: TemplateDefinition[] = [];

  for (const file of files) {
    const raw = await readFile(new URL(file, templatesDir), 'utf8');
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      throw new Error(`${file} is not valid JSON: ${(error as Error).message}`);
    }
    const errors = validateTemplate(parsed);
    if (errors.length) {
      throw new Error(`${file} failed validation:\n  - ${errors.join('\n  - ')}`);
    }
    defs.push(parsed as TemplateDefinition);
  }

  if (!defs.length) throw new Error('no *.template.json files found');
  return defs;
}

export interface TemplateRow {
  id: string;
  template_key: string;
  document_number: string;
  document_revision: string;
  reference_doc: string | null;
  title: string;
  axle_class: string;
  axle_size: string;
  part_number: string | null;
  definition: TemplateDefinition;
  revision_history: unknown;
  effective_from: Date;
  retired_at: Date | null;
}

type TemplateRecord = Prisma.InspectionTemplateGetPayload<object>;

function toTemplateRow(row: TemplateRecord): TemplateRow {
  return {
    id: row.id,
    template_key: row.templateKey,
    document_number: row.documentNumber,
    document_revision: row.documentRevision,
    reference_doc: row.referenceDoc,
    title: row.title,
    axle_class: row.axleClass,
    axle_size: row.axleSize,
    part_number: row.partNumber,
    definition: row.definition as unknown as TemplateDefinition,
    revision_history: row.revisionHistory,
    effective_from: row.effectiveFrom,
    retired_at: row.retiredAt,
  };
}

/**
 * A revision is never updated in place: the unique key is (document_number,
 * document_revision), so a new revision is a new row and every historical
 * session keeps pointing at the definition it was taken against.
 */
export async function upsertTemplate(database: Db, def: TemplateDefinition): Promise<TemplateRow> {
  const definition = def as unknown as Prisma.InputJsonValue;
  const revisionHistory = (def.document.revisionHistory ?? []) as unknown as Prisma.InputJsonValue;
  const row = await database.inspectionTemplate.upsert({
    where: {
      documentNumber_documentRevision: {
        documentNumber: def.document.number,
        documentRevision: def.document.revision,
      },
    },
    create: {
      templateKey: def.templateKey,
      documentNumber: def.document.number,
      documentRevision: def.document.revision,
      referenceDoc: def.document.reference ?? null,
      title: def.title,
      axleClass: def.appliesTo.axleClass ?? '',
      axleSize: def.appliesTo.axleSize ?? '',
      partNumber: def.appliesTo.partNumber ?? null,
      definition,
      revisionHistory,
      preparedBy: def.document.preparedBy ?? null,
      approvedBy: def.document.approvedBy ?? null,
      effectiveFrom: def.document.issued ? new Date(def.document.issued) : new Date(),
    },
    update: {
      definition,
      revisionHistory,
      title: def.title,
    },
  });
  return toTemplateRow(row);
}

export async function latestTemplate(database: Db, key: string): Promise<TemplateRow | null> {
  const row = await database.inspectionTemplate.findFirst({
    where: { templateKey: key, retiredAt: null },
    orderBy: [{ effectiveFrom: 'desc' }, { documentRevision: 'desc' }],
  });
  return row ? toTemplateRow(row) : null;
}
