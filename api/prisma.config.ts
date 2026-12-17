import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// The same optional .env the API reads, so the CLI and the server agree.
try {
  if (existsSync('.env')) process.loadEnvFile('.env');
} catch {
  // An unreadable .env is not worth failing the CLI over.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
