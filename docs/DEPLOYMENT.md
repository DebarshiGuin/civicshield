# v0.2 operations

The repository release branch is `main`. The active Vercel project is **civicshield-staging** despite its name. Its public domain is [civicshield-pwa.vercel.app](https://civicshield-pwa.vercel.app/). The separate **civicshield** project is retained for v0.1 recovery with Git builds ignored. Never use the old database for v0.2.

For cutover, verify Vercel Settings → Environments → Production → Branch Tracking points at `main` before retiring the previous release branch. Confirm a new Git push produces a Production deployment for the expected SHA, keeps the alias and redirects Google sign-in to the intended Supabase project. Recovery tags are `v0.1.0-recovery` (old stack only) and `v0.2.0-pre-overhaul` (prior pilot build).

### Existing pilot

Do not rerun migrations, import boundaries or seed this project. The owner-only [activation transaction](../scripts/activate-pilot.sql) validates the seven-version ledger, privacy controls, scheduled run, signed approvals, independent landmark pins, wards and route keys. It only enables the two existing cities, and aborts on failed checks. Verify [public flags](https://civicshield-pwa.vercel.app/api/public/service-areas) and both cities in the app. This is a release operation, never an automatic build step. Do not re-enable coverage after a suspension without a new review.

### New installations and recovery

Use the [operator guide](V02_BACKEND.md) for the exact Google callback, Supabase redirect allowlist, server variables, provisioning SQL and coverage approval. No Vercel build applies migrations. Keep production credentials out of previews.

Vercel Git integration continues to build the configured production branch. Server configuration rejects Vercel Preview and Development environments even when variables are present. A preview can show the public shell but cannot validate authenticated workflows. Rehearse on a separate local stack or an isolated Vercel project with its own production origin, Supabase project, Google callbacks and server secrets. Never share the live project or its keys with staging.

1. Review the integrated commit and both CI jobs. Confirm the owner has a separate database backup and private Storage copy. Check that all existing v0.1 cases and configuration may be archived.
2. Verify the selected project, its migration ledger and the dry run. With the pinned CLI use `supabase migration list --linked` and `supabase db push --linked --dry-run` on an approved operator machine. An existing v0.1 project should need only the three [December 24 migrations](DATABASE.md). A project already on 20261224000200 needs only 20261224000300. Stop on any discrepancy.
3. Schedule an owner-approved cutover with the old application offline. Apply only the reviewed pending migrations, without a seed. Run [the read-only structural checks](../scripts/check-deployment.sql). Keep the bucket private and the private schema outside the Data API.
4. Enable Google only. Configure the approved Vercel production environment and use the reviewed release commit. Rehearse Google sign-in and sign-out, authority revocation, disabled areas, routing, media, persistence and audit history before opening access. Follow the [owner coverage checks](BACKEND_AUDIT.md#owner-only-coverage-procedure) for each city. A viewport cannot authorize reporting. Verify the five-minute job in Cron history and completed scheduler_runs rows. The local overdue fixture check is inapplicable to hosted data.
5. On failure stop traffic and disable coverage. Preserve new records. Roll back only to a build compatible with the current schema and authentication model. Never re-enable the shared login or reset the hosted database. Recovery from a backup requires a separately reviewed owner decision.

The health endpoint indicates application liveness only. A live OAuth exchange and end-to-end acceptance must be recorded separately.
