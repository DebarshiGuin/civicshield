# Release verification

CI runs the app and database jobs on pushes to `main` and on pull requests targeting `main`. A topic branch with an open pull request triggers only the pull request run.

Use Node 24. Follow [CI](../.github/workflows/ci.yml) on a clean, disposable local Supabase stack. Commands below assume no previous project data. Never use production credentials, traces or real incident photographs.

```sh
npm ci
npm run check
npx playwright install --with-deps --only-shell chromium
npm run test:e2e
supabase start --exclude studio,edge-runtime,logflare,vector,supavisor
psql_local() {
  docker exec -i supabase_db_civicshield psql -X -U postgres -d postgres -v ON_ERROR_STOP=1
}
psql_local < scripts/check-deployment.sql
supabase db reset --local --no-seed --version 20261225000100
supabase db push --local --dry-run
supabase db reset --local --no-seed --version 20261226000100
node tests/integration/upgrade-failure.mjs
supabase db reset --local --no-seed --version 20261226000200
psql_local < tests/integration/test-seed.sql
node tests/integration/upgrade-failure.mjs stability
supabase db push --local --dry-run
supabase db push --local --yes
psql_local < scripts/check-deployment.sql
psql_local < tests/integration/test-seed.sql
psql_local < tests/integration/test-seed.sql
node tests/integration/backend.mjs --prepare
supabase test db
```

Wait for the installed five-minute job before any manual sweep. Run `psql_local < scripts/check-cron.sql` until a completed scheduled receipt shows two new escalations and two distinct deadline kinds. CI enforces a timeout.

```sh
node tests/integration/check-activation.mjs
node tests/integration/plans.mjs
node tests/integration/backend.mjs
node tests/integration/recovery.mjs
node tests/integration/browser.mjs
```

- The app job runs lint, type checking, unit tests, the production build and the public Playwright suite. Intercepted map responses cover loading, errors, filters and pagination. Browser location is controlled. Public, citizen and verifier screenshots cover 360, 390, 768, 1024, 1440 and 1920 pixels in light and dark modes. Public tests also retain 375 and 1280 pixels. Theme checks sample the first rendering opportunity with body content. External tiles are blocked for reproducibility.
- The pilot rehearsal exercises activation twice inside a rollback and rejects missing provenance, missing approval, incorrect routing, swapped axes and missing wards. It connects only to the disposable Docker database. The database job verifies the migration ledger and grants, seed repeatability, pgTAP assertions, scheduled records, ticket transitions, authorization, concurrent retries, private media and signed URLs.
- The browser integration uses real Next.js, Auth, PostgreSQL and Storage for the five-role lifecycle and an application restart. It then runs the protected Playwright cases with real Auth cookies and selected intercepted API responses. Both sets pass through server layout and proxy checks. A redirect to login fails protected assertions. CI retains only designated screenshots of local fixture dashboards for one day.
- Local Auth issues genuine sessions. The test harness simulates Google identity and OAuth authentication records in the disposable database. The city handoff test supplies a local session between the login and report screens. **Live Google consent, redirect exchange and hosted session refresh remain separate release checks.** There is no test login endpoint.

Keep these results separate from hosted acceptance and [physical-device testing](DEMO.md).

### Frontend checks

Public Chromium cases cover keyboard appearance selection, cold reloads, mobile dialogs, loaded cluster counts, saved filters, manifest icon dimensions, offline home navigation, empty Cache Storage and failed offline private requests. Authenticated cases include draft cancellation, explicit pin resets and admin section changes. Use a production build on localhost or HTTPS to check service workers. Verify the platform install prompt, standalone launch, safe areas and camera on physical devices separately.

The upgrade starts at the eighth version. The activation rehearsal also runs the route expansion twice against both disposable ward sets. HTTP tests check account isolation, filtered cursor replay, category correction, withheld locations, derivative access and withdrawal. The real browser workflow reviews an image preview before publication. Physical camera quality, redaction judgement, hosted sign-in and production recovery still require independent checks.

### Operational checks for v0.3

The disposable CI stack lists the three pending versions from ledger eight, stops at nine and injects an error before version ten commits. It checks that the new tables, column and RPC rolled back before applying the original migration through the CLI. Keep this test on the loopback stack.

The database job also runs EXPLAIN ANALYZE on the queue query with 1,000 temporary cases and measures warmed HTTP responses at concurrency four (areas and authenticated tickets) and two (masked WebP). Timings include client overhead. Small sample percentiles describe the CI run only. Do not load-test the hosted pilot. The backup replay covers selected rows and linked object bytes, not full Auth or project recovery.

### Camera and account acceptance

The authenticated browser suite checks the rear-camera hint, gallery fallback, cancellation, preview and removal. File injection exercises the preparation pipeline. It cannot verify a device camera. On a physical phone, repeat capture, cancellation, replacement and permission denial in the browser and installed app. Confirm that choosing a saved photo still works. Test with disposable accounts and non-personal images. Verify separate Profile and Preferences saves survive reload, including a system theme change.

### Stability checks

CI verifies a clean eleven-version install and an upgrade from ten with seeded local data. It injects a transaction failure before applying migration 11 and checks rollback. The SLA comparison includes 2,000 tickets, 6,000 past cycles and 12,000 historical misses. The browser workflow drops a committed complaint response, reloads and retries with the same request ID. Authenticated interaction tests use disposable sessions and controlled fixture responses for timing, image and queue failures. Public tests cover stale tabs, cursor retries, overlapping markers, saved zoom and interrupted menus under both motion preferences.
