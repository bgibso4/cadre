// scripts/generate-contract.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Loads and validates a sync contract JSON file (`{ version, tables }`).
 * Every table must have a non-empty `columns` array, and every entry in its
 * `required` array must also appear in `columns`. Throws naming the first
 * offending table if either check fails.
 * @param {string} contractPath path to the contract JSON file, relative to CWD
 * @returns {{ version: number, tables: Record<string, { columns: string[], required: string[] }> }}
 */
export function loadContract(contractPath) {
  const absolutePath = path.resolve(process.cwd(), contractPath);
  const raw = readFileSync(absolutePath, 'utf-8');
  const contract = JSON.parse(raw);

  for (const [name, config] of Object.entries(contract.tables)) {
    if (!Array.isArray(config.columns) || config.columns.length === 0) {
      throw new Error(`Invalid sync contract: table "${name}" must have a non-empty "columns" array`);
    }
    const required = config.required ?? [];
    for (const col of required) {
      if (!config.columns.includes(col)) {
        throw new Error(
          `Invalid sync contract: table "${name}" required column "${col}" is missing from its "columns" array`,
        );
      }
    }
  }

  return contract;
}

const GENERATED_HEADER =
  '// GENERATED from contracts/sync.json — do not edit. Regenerate: npm run contract';

// The three validation/access functions below are copied VERBATIM from the
// hand-written src/api/tables.ts (pre-codegen) — same names, signatures, and
// semantics, byte-for-byte. Only the ALLOWED_TABLES data literal above them
// is generated from contracts/sync.json.
const VERBATIM_FUNCTIONS = `export type TableName = keyof typeof ALLOWED_TABLES;

export function isAllowedTable(name: string): name is TableName {
  return name in ALLOWED_TABLES;
}

export function validateRecords(
  table: TableName,
  records: Record<string, unknown>[],
): { valid: true } | { valid: false; error: string } {
  const { required } = ALLOWED_TABLES[table];
  for (let i = 0; i < records.length; i++) {
    for (const col of required) {
      if (records[i][col] === undefined || records[i][col] === null) {
        return { valid: false, error: \`Missing required column: \${col} in records[\${i}]\` };
      }
    }
  }
  return { valid: true };
}

export function sanitizeRecord(
  table: TableName,
  record: Record<string, unknown>,
): Record<string, unknown> {
  const { columns } = ALLOWED_TABLES[table];
  const sanitized: Record<string, unknown> = {};
  for (const col of columns) {
    if (record[col] !== undefined) {
      sanitized[col] = record[col];
    }
  }
  return sanitized;
}
`;

/**
 * Serializes a string array to a single-line TS array-of-string-literals,
 * e.g. ['id', 'date', 'updated_at'].
 * @param {string[]} values
 * @returns {string}
 */
function serializeStringArray(values) {
  return `[${values.map((v) => `'${v}'`).join(', ')}]`;
}

/**
 * Builds the src/api/tables.generated.ts source from a loaded contract (as
 * returned by `loadContract`). Pure function of its input — same contract
 * always produces byte-identical output, which is what the staleness test
 * relies on. Table order and column order both follow the contract's own
 * (insertion) order.
 * @param {ReturnType<typeof loadContract>} contract
 * @returns {string}
 */
export function emitTables(contract) {
  const tableEntries = Object.entries(contract.tables)
    .map(([name, config]) => {
      return `  ${name}: {
    columns: ${serializeStringArray(config.columns)},
    required: ${serializeStringArray(config.required)},
  },`;
    })
    .join('\n');

  return `${GENERATED_HEADER}

export const ALLOWED_TABLES = {
${tableEntries}
} as const;

${VERBATIM_FUNCTIONS}`;
}

function main() {
  const contract = loadContract('contracts/sync.json');
  const ts = emitTables(contract);
  writeFileSync(path.resolve(process.cwd(), 'src/api/tables.generated.ts'), ts);
}

// Guard so `main()` only fires when this file is executed directly
// (e.g. `node scripts/generate-contract.mjs`), not when imported by Jest's
// babel transform for `.mjs` (see jest.config.js) from contract.test.ts.
const invokedScript = process.argv[1] ? path.basename(process.argv[1]) : '';
if (invokedScript === 'generate-contract.mjs') {
  main();
}
