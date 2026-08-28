// Prisma 7 moved the datasource URL and seed command out of schema.prisma.
// See: https://pris.ly/d/config-datasource and https://pris.ly/d/prisma7-client-config
import { existsSync } from 'node:fs';
import { defineConfig, env } from 'prisma/config';

// Config-based Prisma CLI no longer auto-loads .env before evaluating this
// file, so env() below would otherwise fail to resolve DATABASE_URL.
// The existence check is load-bearing in containers and CI, where the variable
// comes from the real environment and no .env is shipped: `?.` guards the
// method being absent, not the file, so an unguarded call throws ENOENT there.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('DATABASE_URL'),
  },
  migrations: {
    seed: 'tsx prisma/seed.ts',
  },
});
