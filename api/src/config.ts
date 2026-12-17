import { existsSync } from 'node:fs';

// A local .env is optional. Real environment variables win over the file, so a
// container or a test run is never overridden by whatever is on disk.
try {
  if (existsSync('.env')) process.loadEnvFile('.env');
} catch {
  // An unreadable .env is not worth crashing the API over; the environment
  // variables it would have set are checked where they are used.
}

export const config = {
  port: Number(process.env.PORT) || 4000,
  /**
   * Bind address. A container has to listen on 0.0.0.0 to be reachable from
   * the other services; the default keeps a bare dev process off the LAN.
   */
  host: process.env.HOST ?? '127.0.0.1',
  /** When set, the API talks to a real Postgres. When absent, local PGlite. */
  databaseUrl: process.env.DATABASE_URL,
  dataDir: process.env.DATA_DIR ?? './.data',
  authSecret: process.env.AUTH_SECRET ?? 'dev-only-secret-change-me',
  tokenTtlSeconds: Number(process.env.TOKEN_TTL_SECONDS ?? 8 * 60 * 60),
  defaultTemplateKey: process.env.DEFAULT_TEMPLATE_KEY ?? 'ronsco.qaf-7.1-a31',
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  /** Public web origin, used to build links that leave the API by email. */
  appUrl: (process.env.APP_URL ?? 'http://127.0.0.1:5173').replace(/\/+$/, ''),
  email: {
    /** `resend` or `log`. Defaults to Resend once a key exists. */
    provider: process.env.EMAIL_PROVIDER ?? (process.env.RESEND_API_KEY ? 'resend' : 'log'),
    from: process.env.EMAIL_FROM ?? 'Axle Manager <onboarding@resend.dev>',
    replyTo: process.env.EMAIL_REPLY_TO || undefined,
    resendApiKey: process.env.RESEND_API_KEY || undefined,
  },
};
