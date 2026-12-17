import express from 'express';
import { config } from './config.ts';
import { errorHandler } from './http.ts';
import { authRouter } from './routes/auth.ts';
import { sessionsRouter } from './routes/sessions.ts';
import { exportsRouter } from './routes/exports.ts';
import { templatesRouter } from './routes/templates.ts';
import { recordsRouter } from './routes/records.ts';
import { insightsRouter } from './routes/insights.ts';
import { usersRouter } from './routes/users.ts';
import { rolesRouter } from './routes/roles.ts';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.use((req, res, next) => {
    res.setHeader('access-control-allow-origin', config.corsOrigin);
    res.setHeader('access-control-allow-headers', 'content-type,authorization');
    res.setHeader('access-control-allow-methods', 'GET,POST,PUT,DELETE,OPTIONS');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'axle-manager-api', time: new Date().toISOString() });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/templates', templatesRouter);
  app.use('/api/sessions', exportsRouter);
  app.use('/api/sessions', sessionsRouter);
  app.use('/api/records', recordsRouter);
  app.use('/api/insights', insightsRouter);
  // Roles and permissions are mounted first: the users router guards every
  // path under /api/admin, and only role managers may reach these.
  app.use('/api/admin', rolesRouter);
  app.use('/api/admin', usersRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'not found' });
  });
  app.use(errorHandler);

  return app;
}
