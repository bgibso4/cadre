// GENERATED from tokens/apex.json — do not edit. Regenerate: npm run tokens

export const Colors = {
  fieldBase: '#090A0C',
  fieldMid: '#0C0E11',
  halo: '#141A22',
  cardTop: '#14161B',
  cardBottom: '#0E1013',
  border: '#20232A',
  borderLight: '#2C3039',
  textPrimary: '#EDEEF0',
  textSecondary: '#8F9098',
  textMuted: '#55575F',
  accent: '#659BC8',
  onAccent: '#0B0C0E',
  logged: '#6CA383',
  accentTint: '#659BC81A',
  loggedTint: '#6CA3831A',
} as const;

export const Radius = {
  card: 10,
  nested: 6,
  pill: 999,
} as const;

export const Type = {
  screenTitle: { size: 20, weight: 800, tracking: -0.3 },
  cardName: { size: 14, weight: 700 },
  heroNumeral: { size: 34, weight: 800, tabular: true },
  value: { size: 13, weight: 600, tabular: true },
  body: { size: 11, weight: 400 },
  eyebrow: { size: 10, weight: 700, tracking: 1.1, uppercase: true },
} as const;

export const HaloGeometry = {
  geometry: 'ellipse 90% 45% at 50% -5%',
  midStopPct: 55,
} as const;
