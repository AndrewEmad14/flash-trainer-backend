import { existsSync } from 'node:fs';
import { defineConfig, env } from 'prisma/config';

// Prisma 7 no longer loads .env automatically. Load it for local CLI use; CI provides real env vars.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // Run by `prisma db seed` (pnpm db:seed / db:reset). Prisma 7 never seeds on its own.
    seed: 'tsx prisma/seed/index.ts',
  },
  datasource: { url: env('DATABASE_URL') },
});
