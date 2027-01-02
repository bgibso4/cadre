import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/**
 * Every library and outside system `src` uses, and the one place that may touch it. Anything not listed fails.
 * To add one, build its gateway first: an interface of our own that names none of the library's types.
 */
const GATEWAYS: Record<string, string> = {
  hono: 'src/gateways/http.ts',
  '@hono/zod-openapi': 'src/gateways/http.ts',
  zod: 'src/gateways/schema.ts',
  'drizzle-orm': 'src/db/',
};

/** Cloudflare's services are globals, not imports. env.ts only declares which of them the Worker is given. */
const PLATFORM_TYPES: Record<string, string[]> = {
  D1Database: ['src/db/', 'src/env.ts'],
  Ai: ['src/clients/classifier.ts', 'src/env.ts'],
  KVNamespace: ['src/gateways/state.ts', 'src/env.ts'],
  Fetcher: ['src/clients/second-brain.ts', 'src/env.ts'],
  RateLimit: ['src/gateways/rate-limit.ts', 'src/env.ts'],
};

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.ts'))
  .map((file) => ({ path: join('src', file), code: readFileSync(join('src', file), 'utf8') }));

it('each library is imported in its gateway and nowhere else', () => {
  const strays = files.flatMap(({ path, code }) =>
    [...code.matchAll(/(?:from|import)\s*\(?\s*['"]([^'".][^'"]*)['"]/g)]
      .map((match) => match[1]!)
      .filter((name) => {
        const library = Object.keys(GATEWAYS).find((known) => name === known || name.startsWith(`${known}/`));
        return !library || !path.startsWith(GATEWAYS[library]!);
      })
      .map((name) => `${path} imports ${name}`),
  );
  expect(strays).toEqual([]);
});

it('each Cloudflare service is named in its gateway and nowhere else', () => {
  const strays = files.flatMap(({ path, code }) =>
    Object.entries(PLATFORM_TYPES)
      .filter(([type, places]) => new RegExp(`\\b${type}\\b`).test(code) && !places.some((p) => path.startsWith(p)))
      .map(([type]) => `${path} names ${type}`),
  );
  expect(strays).toEqual([]);
});
