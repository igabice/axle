import { readdir, readFile } from 'node:fs/promises';
import type { Queryable } from '../db.ts';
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
  effective_from: string;
  retired_at: string | null;
}

/**
 * A revision is never updated in place: the unique key is (document_number,
 * document_revision), so a new revision is a new row and every historical
 * session keeps pointing at the definition it was taken against.
 */
export async function upsertTemplate(db: Queryable, def: TemplateDefinition): Promise<TemplateRow> {
  const { rows } = await db.query<TemplateRow>(
    `insert into inspection_template
       (template_key, document_number, document_revision, reference_doc, title,
        axle_class, axle_size, part_number, definition, revision_history,
        prepared_by, approved_by, effective_from)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, coalesce($13::timestamptz, now()))
     on conflict (document_number, document_revision) do update
       set definition = excluded.definition,
           revision_history = excluded.revision_history,
           title = excluded.title
     returning *`,
    [
      def.templateKey,
      def.document.number,
      def.document.revision,
      def.document.reference ?? null,
      def.title,
      def.appliesTo.axleClass ?? '',
      def.appliesTo.axleSize ?? '',
      def.appliesTo.partNumber ?? null,
      JSON.stringify(def),
      JSON.stringify(def.document.revisionHistory ?? []),
      def.document.preparedBy ?? null,
      def.document.approvedBy ?? null,
      def.document.issued ?? null,
    ],
  );
  return rows[0];
}

export async function latestTemplate(db: Queryable, key: string): Promise<TemplateRow | null> {
  const { rows } = await db.query<TemplateRow>(
    `select * from inspection_template
      where template_key = $1 and retired_at is null
      order by effective_from desc, document_revision desc
      limit 1`,
    [key],
  );
  return rows[0] ?? null;
}
