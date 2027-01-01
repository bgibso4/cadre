# Cadre

The Cadre platform repo. npm workspaces, one lockfile at the root.

- `packages/shared/`: `@cadre/shared`, the design tokens, sync contract and sync engine. Read its `CLAUDE.md` before changing it.
- `workers/hub/`: `@cadre/hub`, Cadre Hub, a Cloudflare Worker (Hono, D1).

```bash
npm install       # once, at the root
npm test          # every workspace
npm run typecheck # every workspace
npm test -w @cadre/shared   # one workspace
```

Generated files are never hand-edited; the drift tests fail when they don't match their source.
