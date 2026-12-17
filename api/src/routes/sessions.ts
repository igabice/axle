import { Router } from 'express';
import { requireAuth, requirePermission } from '../auth.ts';
import { PERMISSION } from '../permissions.ts';
import {
  getSession,
  getSessionAudit,
  listOpeners,
  listSessions,
  openSheet,
  recordReadings,
  recordToolChange,
  sameShift,
  scanAxle,
  signSheet,
  submitSheet,
  voidSheet,
} from '../controllers/sessions.controller.ts';

export const sessionsRouter = Router();

sessionsRouter.post('/', requireAuth, requirePermission(PERMISSION.sheetsOpen), openSheet);
sessionsRouter.post('/:id/scan', requireAuth, requirePermission(PERMISSION.sheetsEnter), scanAxle);
sessionsRouter.put(
  '/:id/units/:unitId/readings',
  requireAuth,
  requirePermission(PERMISSION.sheetsEnter),
  recordReadings,
);
sessionsRouter.post(
  '/:id/submit',
  requireAuth,
  requirePermission(PERMISSION.sheetsEnter),
  submitSheet,
);
sessionsRouter.post(
  '/:id/signatures',
  requireAuth,
  requirePermission(PERMISSION.sheetsSign),
  signSheet,
);
sessionsRouter.post('/:id/void', requireAuth, requirePermission(PERMISSION.sheetsVoid), voidSheet);
sessionsRouter.post(
  '/:id/tool-change',
  requireAuth,
  requirePermission(PERMISSION.sheetsEnter),
  recordToolChange,
);
sessionsRouter.get('/', requireAuth, listSessions);
sessionsRouter.get(
  '/same-shift',
  requireAuth,
  requirePermission(PERMISSION.sheetsOpen),
  sameShift,
);
sessionsRouter.get(
  '/openers',
  requireAuth,
  requirePermission(PERMISSION.recordsRead),
  listOpeners,
);
sessionsRouter.get('/:id', requireAuth, getSession);
sessionsRouter.get(
  '/:id/audit',
  requireAuth,
  requirePermission(PERMISSION.auditRead),
  getSessionAudit,
);
