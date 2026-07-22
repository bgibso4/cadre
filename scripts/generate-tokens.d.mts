// Minimal type declarations for generate-tokens.mjs so TypeScript (editor
// language server + ts-jest) can type the import from .ts files. Runtime
// still loads the .mjs implementation.
export function mix(hexA: string, hexB: string, w: number): string;
export function loadTokens(tokensPath: string): {
  derived: { halo: string; tints: { accent: string; logged: string } };
  [key: string]: unknown;
};
export function emitTs(tokens: ReturnType<typeof loadTokens>): string;
export function emitSwift(tokens: ReturnType<typeof loadTokens>): string;
export function emitCss(tokens: ReturnType<typeof loadTokens>): string;
