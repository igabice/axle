import type { Request, Response } from 'express';
import { db } from '../db.ts';
import { conflict, param, sha256 } from '../http.ts';
import { renderRecordPdf } from '../pdf/record-pdf.ts';
import { audit, loadRecord } from './sessions.controller.ts';

/**
 * The signed record as a PDF/A copy of the two-page form.
 *
 * This is the artefact an auditor opens: page one is what was measured, page
 * two is which axles those measurements belong to and who signed it off. The
 * hash sealed at submission is printed on the copy and re-checked against the
 * stored readings at export time.
 */
export async function exportRecordPdf(req: Request, res: Response) {
  const id = param(req, 'id');
  const record = await loadRecord(id);
  if (record.session.status === 'open') conflict('submit the sheet before exporting it');

  // Walk the supersedes chain: the first sheet is revision 1.
  const seen = new Set<string>([id]);
  let recordRevision = 1;
  let cursor = await db().inspectionSession.findUnique({
    where: { id },
    select: { supersedesId: true },
  });
  while (cursor?.supersedesId && !seen.has(cursor.supersedesId)) {
    seen.add(cursor.supersedesId);
    recordRevision += 1;
    cursor = await db().inspectionSession.findUnique({
      where: { id: cursor.supersedesId },
      select: { supersedesId: true },
    });
  }
  const successor = await db().inspectionSession.findFirst({
    where: { supersedesId: id },
    orderBy: { startedAt: 'desc' },
    select: { id: true },
  });

  const actual = sha256(record.units);
  const expected = record.session.recordHash;

  const pdf = await renderRecordPdf({
    ...record,
    recordRevision,
    supersededBy: successor?.id ?? null,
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
}
