import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// These run drizzle-kit or read the source files, which the Workers runtime can't do.
const nodeTests = ['test/db/migrations.test.ts', 'test/gateways.test.ts'];

export default defineConfig(async () => ({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest({
            // Workers AI only runs on the real account, so without this the tests would sign in to it.
            remoteBindings: false,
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
