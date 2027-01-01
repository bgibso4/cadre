import { loadTokens, emitTs } from '../scripts/generate-tokens.mjs';
import * as fs from 'fs';

it('committed apexNative.ts matches a fresh emit (staleness gate)', () => {
  const fresh = emitTs(loadTokens('tokens/apex.json'));
  expect(fs.readFileSync('src/theme/apexNative.ts', 'utf8')).toBe(fresh);
});
it('emitted module exposes the derived halo', async () => {
  const m = await import('../src/theme/apexNative');
  expect(m.Colors.halo).toBe('#141A22');
  expect(m.Colors.accentTint).toBe('#659BC81A');
});
