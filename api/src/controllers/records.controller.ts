import type { Request, Response } from 'express';
import Joi from 'joi';
import { db } from '../db.ts';
import { requiredText, validate } from '../validation.ts';
import { dateOnly } from '../dates.ts';

const recordsQuerySchema = Joi.object({
  serial: requiredText('serial', 80),
});

/**
 * Retrieval by serial is the number in the success criteria: an auditor asks
 * "what did you measure on axle 4471" and the answer has to come back in
 * seconds, from the record as it stood on the day.
 */
export async function listRecords(req: Request, res: Response) {
  const { serial } = validate<{ serial: string }>(recordsQuerySchema, req.query);
  const rows = await db().sessionUnit.findMany({
    where: { serial },
    orderBy: { session: { startedAt: 'desc' } },
    select: {
      role: true,
      verdict: true,
      columnNo: true,
      position: true,
      session: {
        select: {
          id: true,
          sessionDate: true,
          status: true,
          wheelsetSize: true,
          template: { select: { documentNumber: true, documentRevision: true } },
        },
      },
    },
  });

  res.json({
    serial,
    records: rows.map((row) => ({
      sessionId: row.session.id,
      sessionDate: dateOnly(row.session.sessionDate),
      status: row.session.status,
      wheelsetSize: row.session.wheelsetSize,
      documentNumber: row.session.template.documentNumber,
      documentRevision: row.session.template.documentRevision,
      role: row.role,
      verdict: row.verdict,
      column: row.columnNo,
      position: row.position,
    })),
  });
}
