# CivicShield v0.1 | Final release handover

**CONDITIONAL PASS — academic demonstration, 22 December 2026.** The code and disposable integration environment passed. Use the hosted workflow after checking signed-in access, evidence and the latest scheduled run below. If those checks fail, use a rehearsed local stack or clearly announce a preview-only tour.

## Release under review

[main at 5f678b4](https://github.com/DebarshiGuin/civicshield/commit/5f678b445eefcaf112f7753cd51a3149985db35b) includes [Antigravity PR #11](https://github.com/DebarshiGuin/civicshield/pull/11). The 17 changed files cover the dashboards, login and landing pages, evidence and timeline controls, UI tests and presentation notes. GitHub reported zero changed files between tested PR head 70950a9 and this merge. The review used an isolated checkout with the 17 updated files verified against GitHub blob hashes. This handover branch changes documentation and one HTTP test only.

## Evidence

| Source | Observed result |
| --- | --- |
| Local Node 24.24.0, existing installed dependencies, npm run check | ESLint, TypeScript, 41 Vitest tests across four files, and the optimized Next.js webpack build passed |
| Local production build with demo disabled | Two Playwright HTTP tests passed for shell, headers, health and disabled sessions. After extending the disabled test, its targeted rerun passed 1/1. ESLint on the changed spec and tsc --noEmit passed again. |
| [PR #11 app job](https://github.com/DebarshiGuin/civicshield/actions/runs/50873755213/job/157027122338) | Log verified. Clean npm install, check and build passed, 41 unit tests and 19 Playwright tests passed. This suite includes fixtures, intercepted API responses, mobile layouts and GPS fallback. |
| [PR #11 database job](https://github.com/DebarshiGuin/civicshield/actions/runs/50873755213/job/157027122758) | Log verified. Deployment SQL and repeated seed succeeded, 40 pgTAP checks across two files and 141 HTTP checks passed. Installed five-minute schedule produced a persistent receipt and both overdue escalations. The additional local Cron worker check passed. Five-role Chromium workflow, mobile viewport, private images and persistence after a Next.js restart passed. |
| [Hosted site](https://civicshield-pwa.vercel.app) in Chrome | HTTPS homepage showed the new lifecycle section. Health returned status ok and stage A. Guest /api/me returned UNAUTHENTICATED. All five role previews rendered their own headings and the synthetic no-persistence banner. |

CI evidence above belongs to the merged application source. Docker, Supabase CLI and a working Chromium executable were unavailable in the shell. Full suites were not rerun locally. The owner reported a successful hosted core workflow. This review did not sign in to production, inspect private records, verify the deployed SHA, confirm hosted Cron, perform a Vercel redeploy or test a physical phone. The independent hosted checks cover public pages and guest responses only.

## What the evidence covers

- Signed demo sessions use two-hour tokens and a current identity lookup. Contract tests exercise signature validation and expiry. HTTP tests cover session lifecycle, same-origin mutations, scoped access and throttling. The shared access secret lets the presenter choose every handle. Keep it off screen and use only synthetic data.
- The persistent test uses real Next.js handlers, PostgreSQL, PostGIS and private Supabase Storage on CI. It covers citizen reports, verifier approval, automatic routing to Roads, acknowledgement, start, updates, proof, independent closure, complaint, supervisor visibility, reopen approval and manual admin escalation.
- [HTTP suite](../tests/integration/backend.mjs) also covers wrong MIME and size, private media visibility, identical concurrent retries, inactive routes, stale proof and reopen decisions, reassignment, audit event counts and deadline snapshots. [Database tests](../supabase/tests/workflows.test.sql) cover cycle changes, late closure and deduplication. Preview screens use local samples and cannot demonstrate persistence or scheduled execution.

## Findings and decisions

| Priority | Evidence and action |
| --- | --- |
| P0 | No release-stopping application failure reproduced. No runtime patch, migration, credential change or deployment was made. |
| P1 — rehearsal | Reproduced a false readiness signal with DEMO_ENABLED=false. Both /login and /api/health returned 200 while /api/me returned 503. Corrected [the checklist](DEMO_CHECKLIST.md) and extended [the regression test](../tests/e2e/foundation.spec.ts#L16). Also clarified separate browser profiles. The Stage A liveness marker is intentional. |
| P1 — backlog | [Reports](../src/lib/server/db.ts#L18) and [tickets](../supabase/migrations/20261221000200_scope_media.sql#L35) return the newest 100 before [verifier filtering](../src/app/verifier/page.tsx#L33). An older pending case can fall outside the queue. Confirmed by source inspection. No hosted backlog was measured. Use a fresh case for rehearsal. A complete fix requires coordinated query, contract and UI work outside this release. |
| P2 — operations | [Media cleanup](../src/lib/server/media.ts#L12) relies on later uploads. [Cron](../supabase/migrations/20261221000400_management.sql#L14) can revisit previously recorded misses. Unique constraints guard duplicate effects. No hosted capacity or timing failure was observed. |

## Presenter checks and walkthrough

1. Before screen sharing, confirm the Vercel production alias serves the reviewed main build. Check Supabase is awake and [check-cron.sql](../scripts/check-cron.sql) shows a recent matched automatic receipt. Record only UTC time and counts. Do not reset, reseed or change credentials for rehearsal.
2. Use separate profiles for citizen, verifier, roads, supervisor and admin. In a clean guest profile expect UNAUTHENTICATED from /api/me. Sign in privately, verify the intended dashboard loads saved data, reload and open a fresh signed photo. Use Refresh link after expiry. Verify the historical escalated case is visible. Check phone GPS denial and manual pin entry if presenting on mobile.
3. In citizen, submit a new synthetic Durgapur, demo-1 pothole with a manual pin and metadata-free JPEG, PNG or WebP under 3 MiB. Save the ID. In verifier, inspect the image and approve with a reason. Confirm one Roads ticket.
4. In roads, acknowledge, start, post progress and upload a different after-photo. In verifier, inspect the proof and accept with a reason. Return to citizen and show the closed timeline after reload.
5. File a complaint and show supervisor visibility. Request reopening and approve as verifier. Demonstrate the separate overdue example and distinguish its recorded source from a manual admin check. Sign out. See [mentor notes](MENTOR_DEMO.md) and [rollback and shutdown](STAGE_C.md).

## Next developer

1. Review this PR and its checks. No merge or production release is needed to use the checklist. A main merge can trigger native Vercel deployment. Avoid deployment during the presentation.
2. After the demo, start from refreshed main. On disposable data add cases with 101 records, including an old pending report and an old ticket with a fresh proof or reopening. Implement scoped pagination and pending filters before the limit. Retain the per-response cap and test all roles.
3. Add local cleanup retry and simultaneous manual/automatic sweep tests before changing maintenance behavior. Run npm run check, npm run test:e2e and the [CI database sequence](../.github/workflows/ci.yml) on an isolated stack. Keep production credentials out of test environments.
