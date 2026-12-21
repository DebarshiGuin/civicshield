# Gemini implementation handoff — UI only

Start from the latest commit on `stage-a/foundation`. Create `gemini/ui` from that exact SHA. Read AGENTS.md, docs/MASTER_SPECIFICATION.md, API_CONTRACTS.md and SECURITY.md first. Do not merge main, deploy, change database/auth, or implement Stage B mutations. Goal: complete usable UI for academic mentor demo with truthful pending backend states.

## Exact ownership
| Work | Editable files | Required integration |
|---|---|---|
| G1 shell/login | src/app/page.tsx, layout.tsx, globals.css, new src/app/login/page.tsx, src/components/ui/**, src/components/navigation.tsx | POST session {handle,secret}; navigate by returned Identity.role, GET me on load, DELETE session on logout; never store secret |
| G2 citizen | new src/app/citizen/page.tsx, src/app/citizen/report/page.tsx, src/app/citizen/tickets/[id]/page.tsx, src/components/citizen/** | GET reports/tickets/catalog; CreateReport form; use React Hook Form/Zod, dynamic Leaflet client-only map and manual pin, photo preview/local validation, upload then report with UUID request_id; ticket detail shows actual timeline or 501 |
| G3 verifier | new src/app/verifier/page.tsx, src/components/verifier/** | list pending reports and proof_pending tickets; review reason required, explicit proof_id/reopen_id |
| G4 staff | new src/app/staff/page.tsx, src/components/staff/** | GET tickets, detail, work actions by transition table; after proof upload, Proof form; show actual error on 501 |
| G5 supervisor/admin | new src/app/supervisor/page.tsx, src/app/admin/page.tsx, src/components/management/** | supervisors escalations and complaints; admin departments/rules/deadlines/manual assignment/scheduler; show actual results only |
| G6 reusable | new src/components/shared/**, src/lib/ui/**, src/fixtures/ui.ts, tests/ui/**, tests/e2e/ui.spec.ts | shared API helper, explicit fixtures, responsive accessible UI, tests for empty/error/loading |
| G7 handoff | new docs/GEMINI_HANDOFF.md | commit SHA, changed paths, screenshots if available, tests run and remaining integration issues |

All other paths are lead-owned. No modification to src/app/api/**, src/lib/server/**, src/lib/contracts/**, supabase/**, package*.json, CI, or existing tests/config without lead review. Existing dependencies suffice; shadcn config is ready; implement needed primitives with Tailwind/clsx/cva. New UI can request contract changes in handoff. No secrets in browser or repo.

## Integration rules
- API helper src/lib/contracts/client.ts; shared schemas are canonical. Handle error envelope and network/parse exceptions. Do not select role based on localStorage. Page layouts may hide controls but server role checks remain authoritative.
- Authenticated reads are real in enabled demo environment. Screen-level fixture preview must be explicitly activated (e.g. development-only query parameter), banner "Synthetic UI preview — no persistence" visible on every screen, never substitute fixture for failed real API. Existing src/fixtures/demo.ts has typed seed examples and 501 envelope. Fixture actions may illustrate transitions in memory only if clearly labeled; real API 501 stays 501 with visible error and no success state.
- Routes after login by handle role. No client-side DB/storage access. Use UUID requests from crypto.randomUUID() once per submission, reuse on retry. Keep 3 MiB limit, JPEG/PNG/WebP; upload target is multipart; client does no privileged verification.
- GPS navigator.geolocation success latitude/longitude/accuracy_m, failure manual pin source manual and null accuracy. Leaflet dynamic import with SSR disabled in a client component; tile attribution visible and no bulk downloads. Default center 23.52/87.31 or 23.23/87.86 by city; map not authoritative ward lookup. Select demo-1 and other manual ward. Photo preview revoke object URL on cleanup.
- Mobile first at 375px, desktop dashboard, keyboard navigation, meaningful labels and status text. No government logos/affiliation. Show every error and loading state. Prioritize full citizen-to-closure path over decorative dashboards.
- Keep timeline chronological, display local times with labels from UTC timestamps; escalation badge independent of status. Independent review buttons only for verifier. See docs/API_CONTRACTS.md and permissions.ts.
- Do not use real photos or real citizen details. Build demo with synthetic sample data and clear academic label.

## Acceptance
Run npm run check and npm run test:e2e. Add UI tests with network mocking for success/501 and invalid input; explicitly distinguish mocked results from real read/auth tests. Commit small focused diffs to gemini/ui. Provide handoff branch and SHA, actual checks and limitations. Stop. Lead will perform Stage B only after user requests it.
