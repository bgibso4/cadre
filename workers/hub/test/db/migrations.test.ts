import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

// Works on a copy, so a drifted schema fails the test without writing a migration into the repo.
let copy: string;
beforeEach(() => {
  copy = mkdtempSync(join(tmpdir(), 'hub-migrations-'));
  cpSync('migrations', copy, { recursive: true });
});
afterEach(() => rmSync(copy, { recursive: true }));

// drizzle-kit reads `--out` as a path relative to the working directory, even an absolute one.
const drizzleKit = (...args: string[]) =>
  execFileSync('npx', ['drizzle-kit', ...args, '--dialect', 'sqlite', '--out', relative('.', copy)], { encoding: 'utf8' });

it('the committed migrations match schema.ts', () => {
  drizzleKit('check');
  // `generate` exits 0 even when it fails, so look for its message rather than for the absence of a new file.
  expect(drizzleKit('generate', '--schema', 'src/db/schema.ts')).toContain('No schema changes');
}, 30_000);
