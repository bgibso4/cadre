// src/theme/spacing.ts
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,

  // Layout tokens
  screenTop: 88,
  screenBottom: 40,
  screenHorizontal: 24,

  // Content gap patterns
  contentGap: 24,
  cardPadding: 24,
  cardPaddingCompact: 20,
  sectionGap: 20,
} as const;

export const FontSize = {
  xs: 10,
  sm: 12,
  body: 13,
  md: 14,
  base: 15,
  lg: 16,
  xl: 18,
  title: 19,
  subtitle: 20,
  xxl: 22,
  sectionTitle: 24,
  xxxl: 28,
  screenTitle: 32,
  hero: 40,

  chartLabel: 9,
  tabLabel: 10,
  sectionLabel: 11,
  logo: 36,
} as const;

export const BorderRadius = {
  xs: 3,
  sm: 6,
  button: 8,
  md: 10,
  cardInner: 12,
  lg: 14,
  xl: 18,
  modal: 20,
  pill: 99,
} as const;
