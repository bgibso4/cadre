# @cadre/shared — Cadre Ecosystem Shared Package

## What This Is

Shared code consumed by all apps in the Cadre ecosystem. Contains design tokens, cloud API types, and a generic sync engine.

**Consumers:**
- **Apex** — iOS workout logging app (`apex` repo)
- **Weight app** — iOS weight/body comp tracker (TBD repo)
- **Health API Worker** — Cloudflare Worker + D1 (`workers/health-api/` in Apex repo, will move)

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
- **Git dependency.** Apps install via `git+https://github.com/...#tag`. No registry.
- **Tokens are the source of truth.** Apps import tokens from here, not local copies.
- **SyncEngine is generic.** Each app provides its own table configs, queries, and transforms.
- **Components are earned.** Nothing goes in `src/components/` until two apps need it.

## Testing

```bash
npm test          # Run all tests
npm run typecheck # TypeScript check
```

## Versioning

Git tags: `v0.1.0`, `v0.2.0`, etc. Tag a new version when making changes that consumers need.
