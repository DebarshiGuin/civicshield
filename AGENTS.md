# Contributor instructions

- Read [project scope](docs/PROJECT.md), [API contracts](docs/API_CONTRACTS.md) and [security](docs/SECURITY.md) before changing behaviour. Keep the current academic prototype functional; duplicate matching and new external services require a separate approved scope.
- Use Node.js 24, npm and the committed lockfile, strict TypeScript, Zod, App Router and existing UI libraries. Avoid unnecessary dependencies.
- Keep database credentials and identity validation on the server. Check the active actor, ownership and department scope before every protected operation. Do not commit secrets, real personal data or real incident photos.
- Preserve typed same-origin API envelopes, explicit errors, UTC timestamps, immutable audit events and transactional, idempotent workflow writes. Preview fixtures must be explicitly labelled and must never be the fallback for a failed live request.
- Do not reset hosted databases or apply destructive migrations without owner approval. Test on disposable local data.
- Before requesting merge, run `npm run check`, `npm run test:e2e` and the database suite where available. Report actual results and unrun checks. Do not merge to main without app/database checks and owner approval.
- Keep the project documentation current. Historical implementation notes are in [docs/archive](docs/archive/README.md).
