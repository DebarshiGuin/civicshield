# Pilot deployment

The repository release branch is `main`. The active Vercel project is **civicshield-staging** despite its name. Its public domain is [civicshield-pwa.vercel.app](https://civicshield-pwa.vercel.app/). The separate **civicshield** project is retained for v0.1 recovery with Git builds ignored. Never use the old database for subsequent releases.

For cutover, verify Vercel Settings → Environments → Production → Branch Tracking points at `main` before retiring the previous release branch. Confirm a new Git push produces a Production deployment for the expected SHA, keeps the alias and redirects Google sign-in to the intended Supabase project. Recovery tags are `v0.1.0-recovery` (old stack only) and `v0.2.0-pre-overhaul` (prior pilot build).

## Existing v0.3.1 pilot

This procedure covers the upgrade from v0.3.1 to v0.3.2. If the database already records migration 11, skip the upgrade and use the [monitoring checklist](#pilot-monitoring-and-recovery).

The v0.3.2 app needs migration 11. Apply it before deploying the app. The old app can run against the upgraded database during cutover. No planned outage or change to reporting flags is required. A short table lock is needed for the new media column and index. Schedule a quiet period and stop on lock timeout.

1. Verify the PR, both CI jobs, project reference, live SHA, ten-version ledger through `20261226000200`, and a linked dry run with **only** [20261228000100_stability.sql](../supabase/migrations/20261228000100_stability.sql) pending. Use `supabase migration list --linked` and `supabase db push --linked --dry-run` from a trusted operator machine. Record row counts, Storage inventory, routing, permissions and current scheduler receipts.
2. Follow [backup and recovery](#backup-and-recovery). Use a fresh backup and isolated restoration verification for this release. Archive readability or an earlier waiver does not satisfy that check. Obtain explicit owner approval before changing production.
3. Configure a new independent `CRON_SECRET` for Vercel Production only. Apply the reviewed pending migration without a seed. Verify [deployment checks](../scripts/check-deployment.sql), 43 Durgapur wards, 35 Burdwan wards, the 1,170 existing pilot routes, three deadline rules, both [public flags](https://civicshield-pwa.vercel.app/api/public/service-areas) and the next five-minute scheduler receipt. Reconcile any live writes since backup. Never run the activation script or import coverage again on the existing pilot.
4. Only after verification, merge the approved PR. Confirm Vercel automatically serves that main SHA, both cities, private-route protections and Google sign-in. Reload older tabs and installed clients. Old full-profile forms can overwrite newer edits. Confirm [media maintenance](V02_BACKEND.md#abandoned-uploads) on its first daily invocation.
5. On migration failure leave v0.3.1 running. Inspect the ledger and transaction result before retrying. On application failure restore the verified v0.3.1 deployment and retain migration 11. The old app lacks the daily global cleanup and the new stability protections. Prefer a reviewed forward fix. Preserve intervening writes and avoid database reversal, resets or automatic restore.

## New installations and older upgrades

Use the [operator guide](V02_BACKEND.md) for the exact Google callback, Supabase redirect allowlist, server variables, provisioning SQL and coverage approval. No Vercel build applies migrations. Keep production credentials out of previews.

Vercel Git integration continues to build the configured production branch. Server configuration rejects Vercel Preview and Development environments even when variables are present. A preview can show the public shell but cannot validate authenticated workflows. Rehearse on a separate local stack or an isolated Vercel project with its own production origin, Supabase project, Google callbacks and server secrets. Never share the live project or its keys with staging.

1. Review the integrated commit and both CI jobs. Confirm the owner has a separate database backup and private Storage copy. Keep the archived v0.1 project separate.
2. Verify the selected project, its migration ledger and the dry run. With the pinned CLI use `supabase migration list --linked` and `supabase db push --linked --dry-run` on an approved operator machine. At version 20261225000100 expect 20261226000100, 20261226000200 and 20261228000100 in that order. For older installations compare the complete [ledger](DATABASE.md). Stop on any discrepancy.
3. For a v0.2.2 or earlier upgrade, take the incompatible app offline with owner approval. Commit the enum migration before moderation, then apply stability. Apply only the reviewed pending migrations, without a seed. Run [the read-only structural checks](../scripts/check-deployment.sql). Keep the bucket private and the private schema outside the Data API.
4. Enable Google only. Configure the approved Vercel production environment and use the reviewed release commit. Rehearse Google sign-in and sign-out, authority revocation, disabled areas, routing, media, persistence and audit history before opening access. Follow the [owner coverage checks](V02_BACKEND.md#owner-only-coverage-procedure) for each city. A viewport cannot authorize reporting. Verify the five-minute job in Cron history and completed scheduler_runs rows. The local overdue fixture check is inapplicable to hosted data.
5. On failure keep traffic stopped and preserve coverage settings. Preserve new records. Roll back only to a build compatible with the current schema and authentication model. Never re-enable the shared login or reset the hosted database. Recovery from a backup requires a separately reviewed owner decision.

The health endpoint indicates application liveness only. A live OAuth exchange and end-to-end acceptance must be recorded separately.

## Backup and recovery

1. Use a consistent database snapshot. Reconcile any concurrent private uploads against the snapshot and retain a record of later writes. Record the running Git SHA, migration versions, project reference, extension versions, row counts and latest scheduler receipts. Take an encrypted, owner-controlled database backup covering application schemas, account bindings, required Auth data and migration history. Keep configuration and credentials separately. Export private objects via the Storage API with key, content type, byte count and checksum. A database dump does not contain the file bytes. Verify an empty bucket against the evidence rows too.
2. Check archive integrity and inventory. Restore only into an isolated compatible Supabase target with external access and scheduling disabled. Restore matching extensions, roles and schema, then Auth identities with the original UUIDs, application data in dependency order and sequences. Restore grants, RLS and private bucket settings. Upload the verified bytes under the original keys through Storage. Do not insert Storage metadata directly. Check referential integrity, counts, spatial coverage, every object checksum, role isolation and signed evidence access. Invalidate old sessions. Test the matching app before allowing a single scheduler to run.
3. Restoring production requires a separate owner-approved recovery plan. If a v0.2.2 upgrade stopped after the enum change, leave unused values in place and reconcile the ledger. After moderation and route expansion, v0.2.2 cannot parse the new categories or publication decisions. Keep that incompatible client offline and forward-fix or use an independently restored matching stack. Never overwrite the live project.

The [disposable recovery check](../tests/integration/recovery.mjs) rehearses application archive inspection, media, preference and publication row replay and byte comparisons of linked files. It cannot certify a hosted Auth recovery or guarantee a provider restore point.

## Pilot monitoring and recovery

Use an owner-controlled encrypted disk and a separate encrypted offline copy. Schedule a daily private backup and another before each cutover. Check exit status, archive inventory, readability, hashes and a separate Storage inventory every run. Keep seven daily and four weekly sets if local capacity permits. Test an isolated restore monthly and before a release. Exclude backups and credentials from Git, CI artifacts and synced folders. Store unattended credentials only in an OS-protected credential store.

Use the existing Vercel and Supabase logs and the read-only scheduler check. Review 5xx counts, repeated 429s, Storage size and function usage. Escalate two missed five-minute ticks, a failed backup, or a failed public health and coverage check on two consecutive attempts. Liveness alone cannot verify authorization or ticket processing. Use an existing trusted machine for optional scheduled GET checks. Do not submit synthetic reports. Monitor new queues, media rendering and storage headroom before expanding the pilot.
