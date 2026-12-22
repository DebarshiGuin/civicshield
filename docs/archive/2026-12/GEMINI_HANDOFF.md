# Gemini Frontend Handoff (`stage-b/gemini-frontend`)

- **Base Stage A commit:** `7d36d3a` (merged via `a6a254e`)
- **Working branch:** `stage-b/gemini-frontend`
- **Scope:** Frontend UI implementation only (`GEMINI.md` G1–G7). No database migrations, authentication internals, API route handlers, shared contracts, permission logic, dependencies, or CI configs were modified.

## Completed features

### G1 — Shell, navigation, and sign-in
- `src/app/globals.css`, `src/app/layout.tsx`: CivicShield design tokens, accessible focus rings, semantic status palette, mobile-first layout, academic disclaimer footer.
- `src/app/page.tsx`: Overview landing page preserving `"CivicShield"` heading and `"Stage A foundation"` text (for `tests/e2e/foundation.spec.ts`), plus explicit `?preview=1` workspace entry cards.
- `src/app/login/page.tsx`: `POST /api/session` (React Hook Form + Zod `Login`), `GET /api/me` check on load, `DELETE /api/session` logout, server-derived `Identity.role` navigation, quick-fill demo handles (secret required, never stored in browser storage).
- `src/components/navigation.tsx`: Responsive desktop & mobile navigation bar with active link highlighting and sign-out controls.
- `src/components/ui/{button,form-controls,card,alert}.tsx`: Accessible Tailwind + `clsx`/`cva` UI primitives.

### G2 — Citizen experience
- `src/app/citizen/page.tsx`: Scoped reports & tickets dashboard (`GET /api/reports`, `GET /api/tickets`, `GET /api/catalog`) with loading, empty, and real API error states.
- `src/app/citizen/report/page.tsx`: React Hook Form + Zod `CreateReport` form, dynamic client-only Leaflet map (`ssr: false`), OSM attribution, city-based default centers (`durgapur` 23.52/87.31, `bardhaman` 23.23/87.86), GPS lookup with manual fallback (`accuracy_m: null`), manual ward selector (`demo-1`, `demo-2`, custom), photo preview with ≤3 MiB JPEG/PNG/WebP validation and `URL.revokeObjectURL` cleanup, `POST /api/media` → `POST /api/reports` with UUID `request_id` reused on retry.
- `src/app/citizen/tickets/[id]/page.tsx`: Detail view (`GET /api/tickets/[id]`), chronological UTC→local timeline, independent escalation badge, overdue deadline badges, signed media viewer (`GET /api/media/[id]`), complaint form (`POST /api/tickets/[id]/complaints`), and reopen request form (`POST /api/tickets/[id]/reopen`).
- `src/components/citizen/{location-map,location-picker}.tsx`: Dynamic Leaflet map using `CircleMarker` (no broken default marker PNG paths).

### G3 — Verifier interface
- `src/app/verifier/page.tsx` & `src/components/verifier/review-card.tsx`: Pending reports review queue and `proof_pending` / `closed` ticket selector showing explicit `proof_id` and `reopen_id`. Mandatory review reason (`Reason` schema: 3–1000 chars). Independent approve/reject actions only for verifier role.

### G4 — Department staff dashboard
- `src/app/staff/page.tsx` & `src/components/staff/ticket-workbench.tsx`: Department-scoped ticket queue and workbench. Work actions gated strictly by `src/lib/contracts/permissions.ts` `transitions` table (`acknowledge`, `start`, `update`). Proof photo upload (`purpose="proof"`, `ticket_id`) + `POST /api/tickets/[id]/proof` enabled only when status is `in_progress`.

### G5 — Supervisor & Administrator interfaces
- `src/components/management/assign-form.tsx`: Shared `Assign` Zod-validated manual assignment form.
- `src/app/supervisor/page.tsx`: Escalated ticket queue, deadline escalation badges (showing `cycle`, `deadline_kind`, `source: cron | manual`), independent citizen complaints list, audit timeline, and manual reassignment form.
- `src/app/admin/page.tsx`: Catalog tables and upsert forms for departments (`POST /api/admin/departments`), routing rules (`POST /api/admin/rules`), deadline rules (`POST /api/admin/deadlines`), manual ticket assignment including unassigned cases (`POST /api/tickets/[id]/assign`), and manual scheduler run (`POST /api/admin/scheduler` with `{}`).

### G6 — Shared utilities, explicit fixtures, and tests
- `src/lib/ui/{api,format,request-id,use-session}.ts`: Safe wrapper around canonical `src/lib/contracts/client.ts` catching network/parse errors, UTC→local formatting, UUID `request_id` hook, photo validation, and session hook.
- `src/components/shared/{photo-input,shell,status,ticket-timeline}.tsx`: Persistent `"Synthetic UI preview — no persistence"` banner when `?preview=1` is explicitly passed; never falls back to fixtures on failed real API calls.
- `src/fixtures/ui.ts`: Contract-validated synthetic dataset for `?preview=1` preview mode.
- `tests/ui/helpers.test.ts`: Vitest unit tests for UI helpers, `safeApi` error handling, and fixture contract validation.
- `tests/e2e/ui.spec.ts`: Playwright E2E tests using mocked `/api/**` routes for login validation/503, explicit preview banner across role pages, mocked citizen dashboard + real HTTP 501 detail error, mocked verifier review HTTP 501 error, and 375px mobile overflow check.

## Changed / added files

- Modified: `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`
- Added:
  - `src/app/login/page.tsx`
  - `src/app/citizen/page.tsx`, `src/app/citizen/report/page.tsx`, `src/app/citizen/tickets/[id]/page.tsx`
  - `src/app/verifier/page.tsx`, `src/app/staff/page.tsx`, `src/app/supervisor/page.tsx`, `src/app/admin/page.tsx`
  - `src/components/navigation.tsx`
  - `src/components/ui/{alert,button,card,form-controls}.tsx`
  - `src/components/shared/{photo-input,shell,status,ticket-timeline}.tsx`
  - `src/components/citizen/{location-map,location-picker}.tsx`
  - `src/components/verifier/review-card.tsx`
  - `src/components/staff/ticket-workbench.tsx`
  - `src/components/management/assign-form.tsx`
  - `src/lib/ui/{api,format,request-id,use-session}.ts`
  - `src/fixtures/ui.ts`
  - `tests/ui/helpers.test.ts`
  - `tests/e2e/ui.spec.ts`
  - `docs/GEMINI_HANDOFF.md`

## Actual validation results

Executed locally on `Windows` (local Node `v26.15.0` / npm `12.2.3`; `package.json` specifies `node: 24.x` for CI/Vercel):

| Check | Actual result |
|---|---|
| `npm run lint` (`eslint . --max-warnings=0`) | Passed — 0 errors, 0 warnings |
| `npm run typecheck` (`next typegen && tsc --noEmit`) | Passed |
| `npm test` (`vitest run`) | Passed — 2 test files, 14 tests (`tests/contracts.test.ts` 6, `tests/ui/helpers.test.ts` 8) |
| `npm run build` (`next build --webpack`) | Passed — all 21 App Router routes built cleanly |
| HTTP smoke probe (`DEMO_ENABLED=false`, port `3012`) | Passed — `/`, `/login`, `/citizen`, `/citizen/report`, `/citizen/tickets/[id]`, `/verifier`, `/staff`, `/supervisor`, `/admin`, `/api/health` returned `200`; `/api/me` failed closed with `503` |
| Playwright HTTP tests (`tests/e2e/foundation.spec.ts`) | Passed — `health and shell HTTP respond` and `disabled demo fails closed` passed |
| Playwright browser render tests (`foundation.spec.ts` shell + `tests/e2e/ui.spec.ts`) | **Not run / blocked locally**: Playwright Chromium (`chromium-1260`) is not installed in `%LOCALAPPDATA%\ms-playwright` and no local Chrome/Edge binary was found. Must be verified in GitHub Actions CI or after `npx playwright install chromium`. |
| `supabase test db` | Not run (out of frontend scope; no DB changes made) |

## Pending Stage B backend integrations (real HTTP 501 stubs)

Every Stage B write and detail endpoint is wired to the exact contract in `docs/API_CONTRACTS.md` and displays the real server error envelope without faking success:

- `POST /api/media` and `GET /api/media/[id]`
- `POST /api/reports` and `POST /api/reports/[id]/review`
- `GET /api/tickets/[id]`
- `POST /api/tickets/[id]/assign`, `/work`, `/proof`, `/proof-review`, `/complaints`, `/reopen`, `/reopen-review`
- `POST /api/admin/departments`, `/rules`, `/deadlines`, `/scheduler`

## Notes for Codex / Stage B review

- **Contract observations:** No contract edits were requested or made. When `GET /api/tickets/[id]` is implemented in Stage B, supervisor/verifier/staff/citizen scoping will immediately populate all timeline, proof, escalation, complaint, and reopen sections without frontend changes.
- **Explicit preview mode:** Activated strictly via `?preview=1` query parameter with a persistent banner (`Synthetic UI preview — no persistence`). Real API failures (401, 403, 501, 503, network error) never fall back to fixtures.
- **Screenshots:** Not captured locally due to missing Chromium executable in the sandbox environment.
- **Out of scope:** No duplicate matching, ML, external notifications, or real municipal data added.
