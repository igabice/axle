import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, requirePermission } from '../auth.ts';
import { PERMISSION } from '../permissions.ts';
import { conflict, param, sha256 } from '../http.ts';
import { renderRecordPdf } from '../pdf/record-pdf.ts';
import { audit, loadRecord } from './sessions.ts';

export const exportsRouter = Router();

/**
 * The signed record as a PDF/A copy of the two-page form.
 *
 * This is the artefact an auditor opens: page one is what was measured, page
 * two is which axles those measurements belong to and who signed it off. The
 * hash sealed at submission is printed on the copy and re-checked against the
 * stored readings at export time.
 */
exportsRouter.get(
  '/:id/record.pdf',
  requireAuth,
  requirePermission(PERMISSION.recordsExport),
  async (req, res) => {
    const id = param(req, 'id');
    const record = await loadRecord(id);
    if (record.session.status === 'open') conflict('submit the sheet before exporting it');

    const ancestry = await db().query<{ revision: number }>(
      `with recursive chain as (
         select id, supersedes_id, 1 as depth from inspection_session where id = $1
         union all
         select s.id, s.supersedes_id, chain.depth + 1
           from inspection_session s join chain on s.id = chain.supersedes_id
       )
       select max(depth)::int as revision from chain`,
      [id],
    );
    const successor = await db().query<{ id: string }>(
      'select id from inspection_session where supersedes_id = $1 order by started_at desc limit 1',
      [id],
    );

    const recordRevision = Number(ancestry.rows[0]?.revision ?? 1);
    const actual = sha256(record.units);
    const expected = record.session.recordHash;

    const pdf = await renderRecordPdf({
      ...record,
      recordRevision,
      supersededBy: successor.rows[0]?.id ?? null,
      integrity: { expected, actual, matches: expected !== null && expected === actual },
      exportedBy: req.user!.name,
      generatedAt: new Date(),
    });

    // A copy leaving the system is itself a record event.
    await audit(db(), 'inspection_session', id, 'record_exported', req.user!.name, {
      recordRevision,
      recordHash: expected ?? actual,
      hashMatches: expected !== null && expected === actual,
      bytes: pdf.byteLength,
    });

    const filename = `${record.template.documentNumber.replace(/[^A-Za-z0-9.-]+/g, '-')}_${id}_rev${recordRevision}.pdf`;
    res.setHeader('content-type', 'application/pdf');
    res.setHeader('content-disposition', `inline; filename="${filename}"`);
    res.setHeader('cache-control', 'no-store');
    res.setHeader('content-length', String(pdf.byteLength));
    res.end(Buffer.from(pdf));
  },
);
