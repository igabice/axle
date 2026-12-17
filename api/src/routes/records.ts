import { Router } from 'express';
import { requireAuth, requirePermission } from '../auth.ts';
import { PERMISSION } from '../permissions.ts';
import { listRecords } from '../controllers/records.controller.ts';

export const recordsRouter = Router();

recordsRouter.get('/', requireAuth, requirePermission(PERMISSION.recordsRead), listRecords);
