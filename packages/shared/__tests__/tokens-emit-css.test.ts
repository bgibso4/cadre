import { loadTokens, emitCss } from '../scripts/generate-tokens.mjs';
import * as fs from 'fs';

it('committed apex-tokens.css matches a fresh emit (staleness gate)', () => {
  const fresh = emitCss(loadTokens('tokens/apex.json'));
  expect(fs.readFileSync('generated/css/apex-tokens.css', 'utf8')).toBe(fresh);
});

it('emitted CSS file has the generated-file header as line 1', () => {
  const fresh = emitCss(loadTokens('tokens/apex.json'));
  expect(fresh.split('\n')[0]).toBe(
    '/* GENERATED from tokens/apex.json — do not edit. Regenerate: npm run tokens (cadre repo) */',
  );
});

it('emitted CSS file contains expected custom properties and geometry comment', () => {
  const fresh = emitCss(loadTokens('tokens/apex.json'));
  expect(fresh).toContain('--accent:#659BC8;');
  expect(fresh).toContain('--halo:#141A22;');
  expect(fresh).toContain('--accent-tint:#659BC81A;');
  expect(fresh).toContain('--r-card:10px;');
  expect(fresh).toContain(
    '/* halo: radial-gradient(ellipse 90% 45% at 50% -5%, var(--halo) 0%, var(--field-mid) 55%, var(--field-base) 100%) */',
  );
});
