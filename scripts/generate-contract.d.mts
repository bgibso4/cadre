// Minimal type declarations for generate-contract.mjs so TypeScript (editor
// language server + ts-jest) can type the import from .ts files. Runtime
// still loads the .mjs implementation.
export function loadContract(contractPath: string): {
  version: number;
  tables: Record<string, { columns: string[]; required: string[] }>;
};
export function emitTables(contract: ReturnType<typeof loadContract>): string;
