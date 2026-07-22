import { loadTokens, mix } from '../scripts/generate-tokens.mjs';

describe('tokens', () => {
  const t = loadTokens('tokens/apex.json');
  it('uses the pinned halo override when present', () => {
    expect(t.derived.halo).toBe('#141A22');
  });
  it('derives the halo via mix when override is absent', () => {
    const u = loadTokens('__tests__/fixtures/tokens-no-halo-override.json');
    expect(u.derived.halo).toBe('#141B21');
    expect(mix('#0C0E11', '#659BC8', 0.09)).toBe('#141B21');
  });
  it('derives 10% tints as 8-digit hex', () => {
    expect(t.derived.tints.accent).toBe('#659BC81A');
    expect(t.derived.tints.logged).toBe('#6CA3831A');
  });
  it('rejects a tokens file missing a required group', () => {
    expect(() => loadTokens('__tests__/fixtures/tokens-missing-card.json')).toThrow(/color\.card/);
  });
});
