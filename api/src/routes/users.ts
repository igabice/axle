import { Router } from 'express';
import { requireAuth, requirePermission } from '../auth.ts';
import { PERMISSION } from '../permissions.ts';
import {
  createInvitation,
  createUser,
  getEmailStatus,
  getUser,
  listInvitations,
  listUsers,
  patchUser,
  revokeInvitation,
} from '../controllers/users.controller.ts';

export const usersRouter = Router();

// People are the keys to every other door, so only a user manager holds them.
usersRouter.use(requireAuth, requirePermission(PERMISSION.usersManage));

usersRouter.get('/users', listUsers);
usersRouter.post('/users', createUser);
usersRouter.get('/users/:id', getUser);
usersRouter.get('/email', getEmailStatus);
usersRouter.get('/invitations', listInvitations);
usersRouter.post('/invitations', createInvitation);
usersRouter.delete('/invitations/:id', revokeInvitation);
usersRouter.patch('/users/:id', patchUser);
