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

## Design rules

- **Everything from outside is reached through a gateway.** A third-party library or an outside system (a web framework, a validator, a database, a Cloudflare service, an AI model) is used in one place, behind types the code owns. Nothing else imports it or names its types, so it can be swapped by changing that one place. Build the gateway with the first use. There are no exceptions to assume: if something seems not to fit, ask Ben.
- In the hub, `workers/hub/test/gateways.test.ts` lists each library and its one place, and fails on any other import. It can't see a library's type handed on through a gateway's own functions; check for that in review.
- **Failures are logged with their cause.** An unexpected error logs its type and where it happened. Its message is logged only if it's a `LoggableError`, because other messages can quote a note.
