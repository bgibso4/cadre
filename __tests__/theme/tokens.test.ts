// __tests__/theme/tokens.test.ts
import { Colors, Spacing, FontSize, BorderRadius } from '../../src/theme';
import type { ColorKey } from '../../src/theme';

describe('Theme Tokens', () => {
  describe('Colors', () => {
    it('exports background colors', () => {
      expect(Colors.bg).toBe('#0a0a0f');
      expect(Colors.card).toBe('#141420');
      expect(Colors.surface).toBe('#1e1e30');
    });

    it('exports text colors', () => {
      expect(Colors.text).toBe('#ffffff');
      expect(Colors.textSecondary).toBe('#a0a0b8');
      expect(Colors.textDim).toBe('#6a6a80');
    });

    it('exports accent colors', () => {
      expect(Colors.indigo).toBe('#6366f1');
      expect(Colors.green).toBe('#22c55e');
      expect(Colors.amber).toBe('#f59e0b');
      expect(Colors.red).toBe('#ef4444');
    });

    it('exports all expected keys', () => {
      const keys = Object.keys(Colors);
      expect(keys).toContain('bg');
      expect(keys).toContain('text');
      expect(keys).toContain('indigo');
      expect(keys).toContain('hypertrophy');
      expect(keys).toContain('cyan');
    });

    it('ColorKey type covers all keys', () => {
      const key: ColorKey = 'bg';
      expect(Colors[key]).toBeDefined();
    });
  });

  describe('Spacing', () => {
    it('exports base spacing scale', () => {
      expect(Spacing.xs).toBe(4);
      expect(Spacing.sm).toBe(8);
      expect(Spacing.md).toBe(12);
      expect(Spacing.lg).toBe(16);
    });

    it('exports layout tokens', () => {
      expect(Spacing.screenTop).toBe(88);
      expect(Spacing.screenHorizontal).toBe(24);
      expect(Spacing.cardPadding).toBe(24);
    });
  });

  describe('FontSize', () => {
    it('exports font size scale', () => {
      expect(FontSize.body).toBe(13);
      expect(FontSize.md).toBe(14);
      expect(FontSize.title).toBe(19);
      expect(FontSize.screenTitle).toBe(32);
      expect(FontSize.hero).toBe(40);
    });
  });

  describe('BorderRadius', () => {
    it('exports border radius scale', () => {
      expect(BorderRadius.sm).toBe(6);
      expect(BorderRadius.button).toBe(8);
      expect(BorderRadius.lg).toBe(14);
      expect(BorderRadius.pill).toBe(99);
    });
  });
});
