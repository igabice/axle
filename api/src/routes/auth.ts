import { Router } from 'express';
import { requireAuth } from '../auth.ts';
import {
  acceptInvite,
  changePassword,
  getInvitation,
  login,
  me,
  pinLogin,
} from '../controllers/auth.controller.ts';

export const authRouter = Router();

authRouter.post('/pin', pinLogin);
authRouter.post('/login', login);
authRouter.get('/me', requireAuth, me);
authRouter.post('/change-password', requireAuth, changePassword);
authRouter.get('/invitation/:token', getInvitation);
authRouter.post('/accept-invite', acceptInvite);
