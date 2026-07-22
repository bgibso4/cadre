/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/__tests__'],
  testMatch: ['**/*.test.ts'],
  // Allow importing .mjs scripts (e.g. scripts/generate-tokens.mjs) from .ts tests.
  //
  // `.mjs` gets its own transform because TypeScript always emits ESM
  // syntax (import/export) for files with a literal `.mjs` extension,
  // regardless of the `module` compiler option — so ts-jest can't produce
  // CommonJS output for it, and a plain `require()` from a CJS test would
  // fail. babel-jest + @babel/plugin-transform-modules-commonjs converts
  // the .mjs source to CommonJS instead, which `require()` can load.
  // `allowJs` on the .ts(x) transform lets ts-jest type-check the import
  // of that .mjs module from tokens.test.ts.
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'mjs', 'json', 'node'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: { allowJs: true } }],
    '^.+\\.mjs$': [
      'babel-jest',
      {
        babelrc: false,
        configFile: false,
        presets: [],
        plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
      },
    ],
  },
};
