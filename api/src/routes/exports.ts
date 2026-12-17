import { Router } from 'express';
import { requireAuth, requirePermission } from '../auth.ts';
import { PERMISSION } from '../permissions.ts';
import { exportRecordPdf } from '../controllers/exports.controller.ts';

export const exportsRouter = Router();

exportsRouter.get(
  '/:id/record.pdf',
  requireAuth,
  requirePermission(PERMISSION.recordsExport),
  exportRecordPdf,
);
