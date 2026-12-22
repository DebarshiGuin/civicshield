# Testing and release validation

Testing separates UI simulations from persistent application integration. A passing build or preview does not prove that the hosted database is ready.

## How to run checks

| Check | Command or source | Coverage |
| --- | --- | --- |
| Static checks and build | `npm run check` | ESLint, TypeScript, Vitest, optimized Next.js build |
| Browser suite | `npx playwright install chromium`, then `npm run test:e2e` | Rendered pages, explicit preview mode, mocked API success/failure, mobile viewport and access behaviour |
| Database tests | `supabase test db` | pgTAP schema, grants, workflow transactions, escalation and consistency |
| Backend integration | `node tests/integration/backend.mjs` | Real Next.js handlers, signed cookie sessions, PostgREST, private Storage and local Cron |
| Persistent browser integration | `node tests/integration/browser.mjs` | Real five-role workflow through built app, evidence and persistence after app restart |

The database and integration commands require a disposable local Supabase stack with the expected seed, not the hosted demonstration database. Follow the exact [CI sequence](../.github/workflows/ci.yml) and [development guide](DEVELOPMENT.md). Running these suites changes local synthetic data.

## Release evidence (22 December 2026)

The reviewed v0.1.0 code includes PR #12, merged at [a880f0b](https://github.com/DebarshiGuin/civicshield/commit/a880f0b3a7d108455c0309d133dfb3c42a4bc630). The [main CI run](https://github.com/DebarshiGuin/civicshield/actions/runs/50979274243) and the [PR #12 CI run](https://github.com/DebarshiGuin/civicshield/actions/runs/50880032199) completed successfully. The following counts are from the release audit associated with PR #12.

| Validation | Recorded result |
| --- | --- |
| Lint, TypeScript, production build | Passed |
| Unit tests (Vitest) | 41/41 |
| Playwright application suite | 19/19 |
| PostgreSQL pgTAP | 40/40 |
| Real backend HTTP checks | 141/141 |
| Four migrations and guarded seed repeated | Passed |
| Installed five-minute Cron schedule, persistent run and overdue seed escalations | Passed on disposable CI database |
| Persistent five-role browser workflow and app restart | Passed on disposable CI database |
| Vercel homepage, guest access and five role previews | Checked in release audit |
| Authenticated hosted report and proof lifecycle | Owner reported success before final release; fresh rehearsal pending |

The checks cover routing and unassigned fallback, scoped access, invalid uploads, signed evidence, stale reviews, concurrent retries, independent closure, complaints, reopening, supervisor reassignment, deadline snapshots and duplicate escalation prevention. See the [original release evidence](archive/2026-12/FINAL_RELEASE_HANDOVER.md) for the provenance, exact environments and limitations.

## Hosted acceptance checklist

Run these on the stable live deployment, separately from CI:

- Confirm the intended production commit, database availability and a recent automatic Cron receipt.
- Sign in privately as distinct roles. On a new synthetic report, verify report photo, routing, work updates, repair proof, closure and persistent ticket history after reload.
- Confirm another citizen and a different department cannot read the case. Check a complaint, reopening and escalated example if time allows.
- Verify persistence after an actual Vercel redeployment and test a physical mobile device, including GPS denial/manual fallback and photo selection.
- Record date, commit, environment, expected/observed outcomes and synthetic reference IDs; do not record secrets, signed links or real coordinates.

Use the [presentation checklist](DEMO_CHECKLIST.md) and [detailed acceptance checklist](DEMO.md). A Vercel deployment success is not identical to application acceptance. No evidence here establishes real-world load capacity, municipal integration, production security certification or physical-device performance.

## Known issues to test next

The current newest-100 record list can hide older actionable cases. Add a 101-record regression with an old pending report and an old ticket carrying fresh pending proof/reopen evidence before implementing pagination and server-side filters. Also test abandoned upload cleanup and concurrent manual/automatic sweeps. See [project roadmap](PROJECT.md).
