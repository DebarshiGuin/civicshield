# Pilot deployment

The repository release branch is `main`. The active Vercel project is **civicshield-staging** despite its name. Its public domain is [civicshield-pwa.vercel.app](https://civicshield-pwa.vercel.app/). The separate **civicshield** project is retained for v0.1 recovery with Git builds ignored. Never use the old database for subsequent releases.

For cutover, verify Vercel Settings → Environments → Production → Branch Tracking points at `main` before retiring the previous release branch. Confirm a new Git push produces a Production deployment for the expected SHA, keeps the alias and redirects Google sign-in to the intended Supabase project. Recovery tags are `v0.1.0-recovery` (old stack only) and `v0.2.0-pre-overhaul` (prior pilot build).

### Existing pilot

The v0.3.1 frontend uses the same ten migrations as v0.3.0. A configured v0.3.0 installation needs only the normal Git deployment. Verify the production SHA, both city flags, map tiles and protected redirects. The previous v0.3.0 build remains compatible with this schema. For a v0.2.2 pilot with eight entries, follow the maintenance steps below. Do not run the [activation transaction](../scripts/activate-pilot.sql) on enabled cities. Do not reseed or reimport coverage. Confirm both [public flags](https://civicshield-pwa.vercel.app/api/public/service-areas) before and after cutover.

### New installations and recovery

Use the [operator guide](V02_BACKEND.md) for the exact Google callback, Supabase redirect allowlist, server variables, provisioning SQL and coverage approval. No Vercel build applies migrations. Keep production credentials out of previews.

Vercel Git integration continues to build the configured production branch. Server configuration rejects Vercel Preview and Development environments even when variables are present. A preview can show the public shell but cannot validate authenticated workflows. Rehearse on a separate local stack or an isolated Vercel project with its own production origin, Supabase project, Google callbacks and server secrets. Never share the live project or its keys with staging.

1. Review the integrated commit and both CI jobs. Confirm the owner has a separate database backup and private Storage copy. Keep the archived v0.1 project separate.
2. Verify the selected project, its migration ledger and the dry run. With the pinned CLI use `supabase migration list --linked` and `supabase db push --linked --dry-run` on an approved operator machine. At version 20261225000100 expect exactly 20261226000100 and 20261226000200. For older installations compare the complete [ledger](DATABASE.md). Stop on any discrepancy.
3. Schedule an owner-approved cutover with the old application offline. Apply only the reviewed pending migrations, without a seed. Run [the read-only structural checks](../scripts/check-deployment.sql). Keep the bucket private and the private schema outside the Data API.
4. Enable Google only. Configure the approved Vercel production environment and use the reviewed release commit. Rehearse Google sign-in and sign-out, authority revocation, disabled areas, routing, media, persistence and audit history before opening access. Follow the [owner coverage checks](V02_BACKEND.md#owner-only-coverage-procedure) for each city. A viewport cannot authorize reporting. Verify the five-minute job in Cron history and completed scheduler_runs rows. The local overdue fixture check is inapplicable to hosted data.
5. On failure keep traffic stopped and preserve coverage settings. Preserve new records. Roll back only to a build compatible with the current schema and authentication model. Never re-enable the shared login or reset the hosted database. Recovery from a backup requires a separately reviewed owner decision.

The health endpoint indicates application liveness only. A live OAuth exchange and end-to-end acceptance must be recorded separately.

### Maintenance upgrade and recovery

1. Quiesce writes. Record the running Git SHA, migration versions, project reference, extension versions, row counts and latest scheduler receipts. Take an encrypted, owner-controlled database backup covering application schemas, account bindings, required Auth data and migration history. Keep configuration and credentials separately. Export private objects via the Storage API with key, content type, byte count and checksum. A database dump does not contain the file bytes. Verify an empty bucket against the evidence rows too.
2. Check archive integrity and inventory. Restore only into an isolated compatible Supabase target with external access and scheduling disabled. Restore matching extensions, roles and schema, then Auth identities with the original UUIDs, application data in dependency order and sequences. Restore grants, RLS and private bucket settings. Upload the verified bytes under the original keys through Storage. Do not insert Storage metadata directly. Check referential integrity, counts, spatial coverage, every object checksum, role isolation and signed evidence access. Invalidate old sessions. Test the matching app before allowing a single scheduler to run.
3. On the intended project, review a linked dry run showing only the two versions listed above. Obtain explicit owner approval. Stop traffic during the upgrade. Commit the enum migration first. Apply the moderation migration separately. Run the structural checks, verify the 43 and 35 ward counts, validate 15 pilot route keys per ward, compare immutable evidence and account counts, and check the next five-minute run. Verify the approved main SHA, OAuth and both cities before resuming service.
4. If only the enum change succeeds, leave unused values in place. Stop and reconcile the ledger. After routing expansion, the old application cannot parse new categories in the admin catalogue and cannot interpret new publication choices. Do not revert the application alone. Keep traffic stopped, preserve all new records, forward-fix or switch to an independently restored, verified matching stack after reconciling intervening writes and obtaining owner approval. Never overwrite the live project.

The [disposable recovery check](../tests/integration/recovery.mjs) rehearses application archive inspection, media, preference and publication row replay and byte comparisons of linked files. It cannot certify a hosted Auth recovery or guarantee a provider restore point.

### Pilot monitoring and recovery

Use an owner-controlled encrypted disk and a separate encrypted offline copy. Schedule a daily private backup and another before each cutover. Check exit status, archive inventory, readability, hashes and a separate Storage inventory every run. Keep seven daily and four weekly sets if local capacity permits. Test an isolated restore monthly and before a release. Exclude backups and credentials from Git, CI artifacts and synced folders. Store unattended credentials only in an OS-protected credential store.

Use the existing Vercel and Supabase logs and the read-only scheduler check. Review 5xx counts, repeated 429s, Storage size and function usage. Escalate two missed five-minute ticks, a failed backup, or a failed public health and coverage check on two consecutive attempts. Liveness alone cannot verify authorization or ticket processing. Use an existing trusted machine for optional scheduled GET checks. Do not submit synthetic reports. Monitor new queues, media rendering and storage headroom before expanding the pilot.
