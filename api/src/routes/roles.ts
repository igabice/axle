import { Router } from 'express';
import { requireAuth, requirePermission } from '../auth.ts';
import { PERMISSION } from '../permissions.ts';
import {
  createRole,
  deleteRole,
  listPermissions,
  listRoles,
  patchRole,
} from '../controllers/roles.controller.ts';

export const rolesRouter = Router();

rolesRouter.use(requireAuth);

rolesRouter.get(
  '/roles',
  requirePermission(PERMISSION.rolesManage, PERMISSION.usersManage),
  listRoles,
);
rolesRouter.post('/roles', requirePermission(PERMISSION.rolesManage), createRole);
rolesRouter.patch('/roles/:key', requirePermission(PERMISSION.rolesManage), patchRole);
rolesRouter.delete('/roles/:key', requirePermission(PERMISSION.rolesManage), deleteRole);
rolesRouter.get('/permissions', requirePermission(PERMISSION.rolesManage), listPermissions);
