import { loadTokens, emitSwift } from '../scripts/generate-tokens.mjs';
import * as fs from 'fs';

it('committed ApexTheme.swift matches a fresh emit (staleness gate)', () => {
  const fresh = emitSwift(loadTokens('tokens/apex.json'));
  expect(fs.readFileSync('generated/swift/ApexTheme.swift', 'utf8')).toBe(fresh);
});

it('emitted Swift file has the generated-file header as line 1', () => {
  const fresh = emitSwift(loadTokens('tokens/apex.json'));
  expect(fresh.split('\n')[0]).toBe(
    '// GENERATED from tokens/apex.json — do not edit. Regenerate: npm run tokens (cadre repo)',
  );
});

it('emitted Swift file contains expected color declarations', () => {
  const fresh = emitSwift(loadTokens('tokens/apex.json'));
  expect(fresh).toContain('static let accent = Color(hex: 0x659BC8)');
  expect(fresh).toContain('static let halo = Color(hex: 0x141A22)');
  expect(fresh).toContain('static let accentTint = Color(hex: 0x659BC8, alpha: 0.1)');
});
