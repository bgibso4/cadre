# @cadre/shared — Cadre Ecosystem Shared Package

## What This Is

Shared code consumed by all apps in the Cadre ecosystem. Contains design tokens, cloud API types, and a generic sync engine.

**Consumers:**
- **Apex** — iOS workout logging app (`apex` repo)
- **Weight app** — iOS weight/body comp tracker (TBD repo)
- **Health API Worker** — Cloudflare Worker + D1 (`workers/health-api/` in Apex repo, will move)

Run the commands below from this folder (`packages/shared`).

## Package Structure

```
src/
  theme/     -- Design tokens: Colors, Spacing, FontSize, BorderRadius
  api/       -- Cloud API contract: table schemas, validation, types
  sync/      -- SyncEngine: generic push-to-cloud sync class
  components/ -- UI primitives (empty — promoted from apps when duplication is real)
```

## Key Decisions

- **No build step.** Consumers (Metro, wrangler) bundle TypeScript source directly.
- **Git dependency.** Apps install a tag of this repo; see Versioning. No registry.
- **Tokens are the source of truth.** Apps import tokens from here, not local copies.
- **SyncEngine is generic.** Each app provides its own table configs, queries, and transforms.
- **Components are earned.** Nothing goes in `src/components/` until two apps need it.

## Canonical sources & codegen

`tokens/apex.json` and `contracts/sync.json` are canonical. Everything else that describes design tokens or the sync API surface is generated from them — never hand-edit a generated file.

```bash
npm run tokens    # tokens/apex.json -> src/theme/apexNative.ts, generated/swift/ApexTheme.swift, generated/css/apex-tokens.css
npm run contract  # contracts/sync.json -> src/api/tables.generated.ts
```

**Generated outputs (committed, generated-file header, do not hand-edit):**

| Source | Output | Consumer |
|---|---|---|
| `tokens/apex.json` | `src/theme/apexNative.ts` | RN theme (additive; frozen app keeps its old palette) |
| `tokens/apex.json` | `generated/swift/ApexTheme.swift` | apex-ios Foundation plan / SwiftUI target |
| `tokens/apex.json` | `generated/css/apex-tokens.css` | Claude Design system + `docs/mockups/` |
| `contracts/sync.json` | `src/api/tables.generated.ts` | `ALLOWED_TABLES` / `isAllowedTable` / `validateRecords` / `sanitizeRecord` — Worker validation + `@cadre/shared/api` consumers |

**The staleness jest tests are the drift gate.** `__tests__/tokens-emit-ts.test.ts`, `__tests__/tokens-emit-swift.test.ts`, `__tests__/tokens-emit-css.test.ts`, and `__tests__/contract.test.ts` each re-run the relevant emitter against the canonical JSON and assert the committed output is byte-identical. There is no separate lint/CI step — `npm test` fails outright whenever a committed generated file has drifted from its source. If you edit a token or contract and don't regenerate, tests go red; that's the whole mechanism.

**Accent-swap procedure** (the worked example for changing the brand accent color):

1. Edit `color.accent.primary` in `tokens/apex.json`.
2. Decide the halo: either pin the new approved pixel-value halo in `color.halo.override`, or **delete** `color.halo.override` entirely to auto-derive it via `mix(color.field.mid, color.accent.primary, color.halo.mixWeight)` (see `loadTokens`/`mix` in `scripts/generate-tokens.mjs`). The mix is a close approximation, not byte-exact — use an override when a design pass hand-picks the exact halo pixel.
3. Run `npm run tokens` to regenerate all three token outputs.
4. Run `npm test` to confirm the staleness tests are green (they will fail first if you forgot step 3).
5. Commit the token change together with the regenerated outputs.
6. Tag a new version (see Versioning) so consumers can pin to the new accent via their git dependency.

## Testing

```bash
npm test          # Run all tests
npm run typecheck # TypeScript check
```

## Versioning

Tags up to `v0.2.1` were made when this package was the whole repo. They still install as before (`github:bgibso4/cadre#v0.2.1`); never move or delete them.

npm can't install a subfolder of a git repo, so a newer version is a tag on this folder's own history, split out from the repo root:

```bash
git tag shared-v0.3.0 "$(git subtree split --prefix=packages/shared)"
```

Push the tag, then install it with `github:bgibso4/cadre#shared-v0.3.0`. Tag a new version when making changes that consumers need. Workspaces in this repo use the source directly and need no tag.
