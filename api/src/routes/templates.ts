import { Router } from 'express';
import { requireAuth, requirePermission } from '../auth.ts';
import { PERMISSION } from '../permissions.ts';
import { getTemplate, listTemplates, reloadTemplates } from '../controllers/templates.controller.ts';

export const templatesRouter = Router();

templatesRouter.get('/', requireAuth, listTemplates);
templatesRouter.get('/:key', requireAuth, getTemplate);
templatesRouter.post('/reload', requireAuth, requirePermission(PERMISSION.templatesManage), reloadTemplates);
