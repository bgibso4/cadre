import { loadContract, emitTables } from '../scripts/generate-contract.mjs';
import * as fs from 'fs';

it('committed tables.generated.ts matches a fresh emit (staleness gate)', () => {
  const fresh = emitTables(loadContract('contracts/sync.json'));
  expect(fs.readFileSync('src/api/tables.generated.ts', 'utf8')).toBe(fresh);
});

it('emitted module has the generated-file header as line 1', () => {
  const fresh = emitTables(loadContract('contracts/sync.json'));
  expect(fresh.split('\n')[0]).toBe(
    '// GENERATED from contracts/sync.json — do not edit. Regenerate: npm run contract',
  );
});

it('generated module includes weight_adjustments with required reason', async () => {
  const { ALLOWED_TABLES } = await import('../src/api/tables.generated');
  expect(ALLOWED_TABLES.weight_adjustments.required).toContain('reason');
});

it('rejects a contract with an empty columns array for a table', () => {
  expect(() => loadContract('__tests__/fixtures/sync-empty-columns.json')).toThrow(/broken_table/);
});

it('rejects a contract where a required column is missing from columns', () => {
  expect(() => loadContract('__tests__/fixtures/sync-required-superset.json')).toThrow(
    /broken_table/,
  );
});
