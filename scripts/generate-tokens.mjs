import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Parses a "#RRGGBB" hex color string into its [r, g, b] channel values.
 * @param {string} hex
 * @returns {[number, number, number]}
 */
function hexToRgb(hex) {
  const clean = hex.replace(/^#/, '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

/**
 * Formats an [r, g, b] triple back into an uppercase "#RRGGBB" hex string.
 * @param {[number, number, number]} rgb
 * @returns {string}
 */
function rgbToHex([r, g, b]) {
  const toHex = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Linearly mixes two hex colors per-channel: round(a + (b - a) * w).
 * @param {string} hexA
 * @param {string} hexB
 * @param {number} w mix weight in [0, 1], weight applied toward hexB
 * @returns {string} uppercase "#RRGGBB"
 */
export function mix(hexA, hexB, w) {
  const [ar, ag, ab] = hexToRgb(hexA);
  const [br, bg, bb] = hexToRgb(hexB);
  const mixed = [
    Math.round(ar + (br - ar) * w),
    Math.round(ag + (bg - ag) * w),
    Math.round(ab + (bb - ab) * w),
  ];
  return rgbToHex(mixed);
}

/**
 * Appends an 8-bit alpha (0-1) to a "#RRGGBB" hex color, producing an
 * 8-digit uppercase hex color, e.g. tint('#659BC8', 0.1) -> '#659BC81A'.
 * @param {string} hex
 * @param {number} alpha
 * @returns {string}
 */
function tint(hex, alpha) {
  const a = Math.round(alpha * 255).toString(16).padStart(2, '0').toUpperCase();
  return `${hex}${a}`;
}

const REQUIRED_PATHS = [
  'color.field',
  'color.halo',
  'color.card',
  'color.border',
  'color.text',
  'color.accent',
  'color.state',
  'color.alpha',
  'radius',
  'type',
];

/**
 * Reads a value at a dot-delimited path from a nested object.
 * @param {object} obj
 * @param {string} pathStr
 * @returns {unknown}
 */
function getAtPath(obj, pathStr) {
  return pathStr.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

/**
 * Validates that all required token groups are present, throwing an error
 * naming the first missing path. Also validates `color.halo.override`,
 * when present, as a "#RRGGBB" hex color.
 * @param {object} tokens
 */
function validateTokens(tokens) {
  for (const requiredPath of REQUIRED_PATHS) {
    const value = getAtPath(tokens, requiredPath);
    if (value === undefined) {
      throw new Error(`Invalid tokens file: missing required group "${requiredPath}"`);
    }
  }
  const override = tokens.color.halo.override;
  if (override !== undefined && !/^#[0-9A-Fa-f]{6}$/.test(override)) {
    throw new Error(
      `Invalid tokens file: "color.halo.override" must be a "#RRGGBB" hex color, got ${JSON.stringify(override)}`,
    );
  }
}

/**
 * Loads and validates a tokens JSON file, returning it with a computed
 * `derived` block (halo color + accent/state tints).
 * @param {string} tokensPath path to the tokens JSON file, relative to CWD
 */
export function loadTokens(tokensPath) {
  const absolutePath = path.resolve(process.cwd(), tokensPath);
  const raw = readFileSync(absolutePath, 'utf-8');
  const tokens = JSON.parse(raw);

  validateTokens(tokens);

  // The halo can be pinned to a hand-approved pixel via `color.halo.override`
  // (the 9% mix is a close approximation of the shipped design color, not
  // byte-exact); without an override it is derived from the mix rule.
  const halo =
    tokens.color.halo.override ??
    mix(tokens.color.field.mid, tokens.color.accent.primary, tokens.color.halo.mixWeight);
  const tintAlpha = tokens.color.alpha.tint;

  const derived = {
    halo,
    tints: {
      accent: tint(tokens.color.accent.primary, tintAlpha),
      logged: tint(tokens.color.state.logged, tintAlpha),
    },
  };

  return { ...tokens, derived };
}

function main() {
  const tokens = loadTokens('tokens/apex.json');
  console.log(JSON.stringify(tokens, null, 2));
}

// Guard so `main()` only fires when this file is executed directly
// (e.g. `node scripts/generate-tokens.mjs`), not when imported — by Jest's
// ts-jest transform (which needs a CommonJS-compatible module, ruling out
// `import.meta.url`) or by future emitter scripts (Tasks 2-4).
const invokedScript = process.argv[1] ? path.basename(process.argv[1]) : '';
if (invokedScript === 'generate-tokens.mjs') {
  main();
}
