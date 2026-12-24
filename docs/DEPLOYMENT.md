# v0.2 deployment gates

Use the [operator guide](V02_BACKEND.md) for the exact Google callback, Supabase redirect allowlist, server variables, provisioning SQL and coverage approval. No Vercel build applies migrations. Keep production credentials out of previews.

Vercel Git integration continues to build the configured production branch. Server configuration rejects Vercel Preview and Development environments even when variables are present. A preview can show the public shell but cannot validate authenticated workflows. Rehearse on a separate local stack or an isolated Vercel project with its own production origin, Supabase project, Google callbacks and server secrets. Never share the live project or its keys with staging.

1. Review the integrated commit and both CI jobs. Confirm the owner has a separate database backup and private Storage copy. Check that all existing v0.1 cases and configuration may be archived.
2. Verify the selected project, its migration ledger and the dry run. With the pinned CLI use `supabase migration list --linked` and `supabase db push --linked --dry-run` on an approved operator machine. An existing v0.1 project should need only the three [December 24 migrations](DATABASE.md). A project already on 20261224000200 needs only 20261224000300. Stop on any discrepancy.
3. Schedule an owner-approved cutover with the old application offline. Apply only the reviewed pending migrations, without a seed. Run [the read-only structural checks](../scripts/check-deployment.sql). Keep the bucket private and the private schema outside the Data API.
4. Enable Google only. Configure the approved Vercel production environment and use the reviewed release commit. Rehearse Google sign-in and sign-out, authority revocation, disabled areas, routing, media, persistence and audit history before opening access. Follow the [owner coverage checks](BACKEND_AUDIT.md#owner-only-coverage-procedure) for each city. A viewport cannot authorize reporting. Verify the five-minute job in Cron history and completed scheduler_runs rows. The local overdue fixture check is inapplicable to hosted data.
5. On failure stop traffic and disable coverage. Preserve new records. Roll back only to a build compatible with the current schema and authentication model. Never re-enable the shared login or reset the hosted database. Recovery from a backup requires a separately reviewed owner decision.

The health endpoint indicates application liveness only. A live OAuth exchange and end-to-end acceptance must be recorded separately.
