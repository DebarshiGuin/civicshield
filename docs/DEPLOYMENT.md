# Deployment and operations (v0.1 archive)

**For v0.2 use [the Google and coverage guide](V02_BACKEND.md). Do not run the demo seed or apply the legacy environment settings below.**

This is an operator runbook. Check off hosted results only on the actual project. Use an isolated, personal, noncommercial demo with invented records, synthetic images and test coordinates. Everyone with the shared login secret can choose **any** handle, including admin. Keep access with the presenter. Never enter municipal or personal data.

The current academic deployment is https://civicshield-pwa.vercel.app/. This guide is for repeatable setup and maintenance; do not recreate or reset a working project.

## 1. Prepare Supabase Free

1. In [Supabase](https://supabase.com/dashboard), select a **Free** organization and **New project**. Use a separate project such as `civicshield-academic-demo`, a unique database password kept in a password manager and a nearby free region. Stop if a new paid organization, upgrade or card is required. Check the Free project cap and usage before the rehearsal. A paused project must be restored ahead of time.
2. Verify the project ref in Project Settings → General. In Data API settings keep the API enabled with `public` exposed. Keep `civic_private` out of exposed schemas. Do not add anon/authenticated grants or Storage policies. Use default Supabase project URLs. Do not connect an automatic environment-variable sync or provision another database through Vercel.
3. In SQL Editor run the read-only query below. On a new project expect no application tables, no CivicShield bucket, no custom Storage policies and either no PostGIS or PostGIS in `extensions`. The migrations install PostGIS and pg_cron. Stop on unrelated data or extension conflicts. For an existing isolated demo, confirm provenance and compare the deployed history and migration files first. Preserve a private database export and a separate copy of Storage objects before changes. A database dump alone does not contain the images.

```sql
select
  (select count(*) from pg_tables where schemaname='public') as public_tables,
  (select count(*) from storage.buckets where id='civicshield-media') as demo_buckets,
  (select count(*) from pg_policies where schemaname='storage') as storage_policies,
  (select extnamespace::regnamespace from pg_extension where extname='postgis') as postgis_schema;
```

### Apply the reviewed migration history

Use one operator and one reviewed checkout. Use a compatible Supabase CLI (the version pinned in [CI](../.github/workflows/ci.yml) uses `--linked`; newer CLI versions may use `--remote` instead) on a trusted terminal with interactive authentication. Keep credentials out of command arguments, transcripts and Git. Replace the project ref placeholder. No Vercel build runs migrations.

```sh
supabase login
supabase link --project-ref <confirmed-demo-project-ref>
supabase migration list --linked
supabase db push --linked --dry-run
```

| Version | What to review |
| --- | --- |
| 20261221000100 | PostGIS, tables, RLS, private bucket, pg_cron |
| 20261221000200 | Scoped reads, media lifecycle and login throttling |
| 20261221000300 | Transactional transitions, audit history and request receipts |
| 20261221000400 | Administration, escalation and the five-minute job |

A fresh project needs all four in order. An existing project needs only migrations not present in its verified ledger. The dry run lists pending migrations and cannot prove schema equivalence. Stop on unexpected changes, untracked tables, a different project, drift or non-prefix history. Do not repair history, include all, reset, drop objects or run local test scripts on hosted data. **Obtain explicit owner approval for any potentially destructive migration or irreversible hosted action before proceeding.** Confirm the target and plan before accepting the CLI prompt.

```sh
supabase db push --linked
supabase migration list --linked
supabase db push --linked --dry-run
```

Expect four matching versions and no pending changes. On error stop, inspect the ledger and actual objects, and review a forward fix. Do not replay raw migration SQL into SQL Editor. Leave the app disabled.

1. In SQL Editor run [check-deployment.sql](../scripts/check-deployment.sql) as postgres. Expect `Deployment structure verified`. It checks the ledger, extensions, 15 tables, access to seven service RPCs and private helpers, Storage settings and exactly one expected deadline job. Any unexpected object/bucket policies need review. In Storage confirm `civicshield-media` is private and only accepts JPEG, PNG and WebP up to 3 MiB. Ensure the global cap permits 3 MiB.
2. On an approved **clean isolated** project run [seed.sql](../supabase/seed.sql) once in SQL Editor. Skip if already seeded. The transaction locks against parallel seed and escalation, skips recognized baseline records and refuses conflicting application data. Never use the seed to repair missing rows. Expect seven handles, three departments, eight routing rules, three deadline rules and one clearly synthetic historical ticket without a photo. The seed contains no login secret.
3. Open Integrations → Cron → Jobs and verify `civicshield-deadlines` is active with `*/5 * * * *`. **Before using the manual button**, wait through the next tick and run [check-cron.sql](../scripts/check-cron.sql) in SQL Editor. Match a recent successful job to a finished persistent receipt. For a fresh seed expect a row with both count columns equal to 2. The next receipt should create 0 new escalations with 2 distinct seed misses retained, assuming no other work is due. An older project may already have manual misses. Inspect its original source and compare two fresh automatic receipts without resetting data. Empty output or a stale row is insufficient. Inspect job history on failure. Do not install a second scheduler.

## 2. Connect Vercel Hobby to GitHub

1. On [Vercel](https://vercel.com/new) select the personal **Hobby** account. Link the repository owner's GitHub account under account Login Connections. Choose Add New → Project → Import Git Repository → GitHub → `DebarshiGuin/civicshield`. Grant repository access only as required. Confirm Hobby eligibility and that the production commit author is recognized as the Hobby owner. If blocked, check Git author linkage and the owner's merge commit. Do not change repository visibility or upgrade.
2. Use root `./`, Next.js, Node **24.x**, default output directory. [vercel.json](../vercel.json) selects `npm ci` and `npm run build` using the committed lockfile and the existing webpack build. Keep Git auto-deploy enabled. Verify Settings → Environments → Production tracks `main` and Settings → Git shows the intended repository. No deploy token, paid add-on, Actions deployment or Vercel Cron is needed.
3. Import with **no credentials** and the demo off. Find the stable Production domain under Domains. Use only the stable HTTPS origin, never a per-build or preview URL. In Environment Variables enable access to System Environment Variables. Do not override Vercel's environment markers. Leave Preview and Development without the demo variables. A preview must have no access to the database even if its code changes.
4. Wait for review and owner approval of the deployment code on `main`. Confirm the automatic production deployment matches the reviewed Git commit before adding credentials. In Supabase Connect copy the Project URL. In Project Settings → API Keys create a dedicated server **secret** key for this app. Store secrets privately. In Vercel Environment Variables add the following to **Production only**. Mark the three secrets Sensitive. Do not prefix them with `NEXT_PUBLIC_`.

| Name | Value source |
| --- | --- |
| `SUPABASE_URL` | Default project HTTPS origin under `supabase.co` |
| `SUPABASE_SECRET_KEY` | Dedicated Supabase secret key, never a publishable or anon key |
| `SESSION_SECRET` | Independent password-manager random 32 bytes encoded as 64 hex characters |
| `DEMO_ACCESS_SECRET` | Separate random 32 bytes encoded as 64 hex characters for the presenter |
| `APP_ORIGIN` | Exact stable HTTPS origin, no path, query or trailing slash |
| `DEMO_ENABLED` | `false` until database checks pass, then `true` only during rehearsal and presentation |

5. Deployments → current reviewed production build → Redeploy to apply environment changes. Confirm the production alias, commit, Node version and successful build. Production denotes the Vercel environment. Only synthetic data belongs here. An owner-approved future push to main should trigger a deployment automatically. Keep the Git deployment entry as evidence. If a preview is generated, verify its demo stays disabled. Never promote a preview with different environment settings.

## 3. Hosted acceptance gates

Use separate fresh browser profiles for each handle. Record only the commit, UTC time, environment, synthetic case references, device, expected and observed status, and pass/fail. Never record request bodies, cookies, environment values, signed links, HAR files or dashboard secrets.

- [ ] HTTP redirects to the canonical HTTPS site. Verify the certificate, no mixed content, and security headers. `/api/health` returns 200 with the original Stage A marker even when credentials are absent. It is liveness only. With the demo disabled `/api/me` returns 503. With production enabled a guest gets 401. A protected preview may first require Vercel authentication.
- [ ] Sign in through `/login`. Check `/api/me` and `/api/catalog` succeed and responses use `no-store`. Inspect cookie attributes only, expecting Secure, HttpOnly, SameSite Strict and path /. Sign out, reload and confirm guest access. An invalid secret gives 401. A cross-origin mutation is forbidden. A different deployment alias cannot be used as the configured origin.
- [ ] Complete the [role and device checklist](DEMO.md) on the actual stable URL. Verify the report and proof photos load via newly issued short-lived links. An unrelated citizen cannot retrieve the ticket or issue a media link (404). A guest gets 401. Verify a private object cannot be retrieved publicly. A signed link is a bearer capability for 60 seconds. Test expiry with cache disabled and a fresh request, not an already rendered image.
- [ ] Verify a real automatic receipt as above. Record two manual admin run IDs. Each must have one finished manual receipt with an actor. Repeated checks cannot duplicate the same cycle/deadline.
- [ ] Redeploy the same reviewed production commit with unchanged variables. Confirm a new deployment ID serving the stable domain. Start fresh sessions. Match report and ticket IDs, reopened status, events, proof decision, complaint, both photos using new links, and scheduler receipts. Repeat scoped denials. A process restart in CI does not certify this gate.

### Failure handling and rollback

| Observation | Operator response |
| --- | --- |
| 503 or failed sign-in | Check production scope, system markers, secret key type, exact variables, project availability, exposed public schema and RPC grants. Redeploy after corrections. |
| 401 / 403 / 404 / 409 | Check identity, canonical origin, ownership and current ticket cycle. Refresh before retrying. Preserve the request ID for an identical retry. |
| 413 / 415 or expired photo | Use a valid synthetic JPEG, PNG or WebP within 3 MiB. Reissue a signed link. Keep the bucket private. |
| 429 | Pause sign-ins for a minute. Attempts share per-handle and global quotas. |
| App regression | Stop writes. In Vercel Deployments use Instant Rollback only to the immediately previous compatible, trusted production build with still-valid environment settings. Recheck the domain and scoped reads. Check automatic production promotion settings before resuming Git releases. Otherwise redeploy a reviewed forward fix. |
| Database or credential incident | Disable demo and redeploy. Isolate affected deployments, review previous URLs and revoke affected keys with owner approval. Vercel rollback does not restore database rows, Storage or Cron. Use preserved exports for reviewed recovery in isolation. No hosted reset. |

After review disable the demo and redeploy. Verify 503 on protected APIs. Remove unused deployment access and rotate both demo secrets. Old deployments may retain their original environment. With owner approval revoke the dedicated Supabase key when retiring the demo, check previous deployment access, and allow issued links to expire. Turning off login does not stop database Cron. Monitor database, job history, Storage and bandwidth usage. Keep the isolated local fallback ready. Confirm the relevant hosted acceptance gates before relying on the live workflow in a demonstration. Unchecked gates are not independently verified.

See [Supabase CLI](https://supabase.com/docs/reference/cli/supabase-db-push), [keys](https://supabase.com/docs/guides/api/api-keys), [Cron](https://supabase.com/docs/guides/cron), [Free limits](https://supabase.com/pricing), [Vercel Git](https://vercel.com/docs/git), [Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), [system variables](https://vercel.com/docs/environment-variables/system-environment-variables) and [Hobby](https://vercel.com/docs/plans/hobby).
