import { Router } from 'express';
import { requireAuth, requirePermission } from '../auth.ts';
import { PERMISSION } from '../permissions.ts';
import { getInsights } from '../controllers/insights.controller.ts';

export const insightsRouter = Router();

insightsRouter.get('/', requireAuth, requirePermission(PERMISSION.insightsRead), getInsights);
