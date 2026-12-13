import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, requirePermission } from '../auth.ts';
import { PERMISSION } from '../permissions.ts';
import { asString } from '../http.ts';

export const recordsRouter = Router();

/**
 * Retrieval by serial is the number in the success criteria: an auditor asks
 * "what did you measure on axle 4471" and the answer has to come back in
 * seconds, from the record as it stood on the day.
 */
recordsRouter.get('/', requireAuth, requirePermission(PERMISSION.recordsRead), async (req, res) => {
  const serial = asString(req.query.serial, 'serial', 80);
  const { rows } = await db().query(
    `select s.id as session_id, s.session_date, s.status, s.wheelset_size,
            t.document_number, t.document_revision,
            u.serial, u.role, u.verdict, u.column_no, u.position
       from session_unit u
       join inspection_session s on s.id = u.session_id
       join inspection_template t on t.id = s.template_id
      where u.serial = $1
      order by s.started_at desc`,
    [serial],
  );

  res.json({
    serial,
    records: rows.map((row) => ({
      sessionId: (row as { session_id: string }).session_id,
      sessionDate: (row as { session_date: string }).session_date,
      status: (row as { status: string }).status,
      wheelsetSize: (row as { wheelset_size: string | null }).wheelset_size,
      documentNumber: (row as { document_number: string }).document_number,
      documentRevision: (row as { document_revision: string }).document_revision,
      role: (row as { role: string }).role,
      verdict: (row as { verdict: string | null }).verdict,
      column: (row as { column_no: number }).column_no,
      position: (row as { position: number }).position,
    })),
  });
});
