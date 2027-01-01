import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// drizzle-kit needs Node, so the migration drift test can't run in the Workers runtime.
const nodeTests = ['test/db/migrations.test.ts'];

export default defineConfig(async () => ({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest({
            wrangler: { configPath: './wrangler.jsonc' },
            miniflare: { bindings: { TEST_MIGRATIONS: await readD1Migrations('./migrations') } },
          }),
        ],
        test: {
          name: 'workers',
          include: ['test/**/*.test.ts'],
          exclude: nodeTests,
          setupFiles: ['./test/apply-migrations.ts'],
        },
      },
      { test: { name: 'node', include: nodeTests } },
    ],
  },
}));
