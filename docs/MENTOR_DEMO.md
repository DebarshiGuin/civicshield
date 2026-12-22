# CivicShield v0.1 — Mentor Demonstration Guide

- **Live deployment:** https://civicshield-pwa.vercel.app/
- **Repository:** `DebarshiGuin/civicshield`
- **Review date:** 23 December 2026
- **Scope:** Academic demonstration using synthetic data for Durgapur and Bardhaman. No municipal or government affiliation is claimed.

---

## 1. Project Overview

CivicShield v0.1 is a full-stack civic hazard-reporting and accountability web application built to prevent reported public hazards from being dropped between submission and closure. Instead of treating reports as isolated chat messages or tickets that a department can silently close, CivicShield separates:

1. **Immutable citizen reports** (evidence photo, coordinates, ward, category, description).
2. **Independent verification** (report approval/rejection and repair proof acceptance/rejection with mandatory reasons).
3. **Scoped department execution** (department-isolated work queue, SLA deadlines snapshotted at assignment, repair proof submission).
4. **Independent oversight** (automated and manual SLA deadline escalations separated from workflow status, citizen complaints, and reopen requests).

Duplicate/multimodal hazard matching is intentionally **outside v0.1** and documented as future work.

---

## 2. Architecture Summary

```text
Next.js 16 App Router (React 19, TypeScript strict, Tailwind v4)
        │  same-origin /api/** with Zod contracts & no-store headers
        ▼
Next Route Handlers (Node 24 runtime on Vercel Hobby)
        │  signed HttpOnly SameSite=Strict cookie + Origin check + actor lookup
        ▼
Server-only DAL & Service RPCs (src/lib/server/**)
        │  row locks, cycle checks, idempotent operation_receipts
        ▼
Supabase PostgreSQL + PostGIS + Private Storage + pg_cron (*/5 * * * *)
```

- **Hosting:** Vercel Hobby native Git integration from `main` (`npm ci`, `npm run build` via webpack).
- **Database:** Isolated Supabase Free project with 4 ordered migrations (`20261221000100`–`20261221000400`), RLS enabled on all 15 application tables, direct `anon`/`authenticated` grants revoked, and `civic_private` hidden from exposed Data API schemas.
- **Media:** Private `civicshield-media` Storage bucket (JPEG/PNG/WebP ≤ 3 MiB, magic-byte container validation, short-lived 60-second signed bearer links only after ownership/linkage checks).
- **Scheduling:** `pg_cron` job `civicshield-deadlines` runs every 5 minutes (`*/5 * * * *`). Admin manual sweeps call the exact same escalation logic and record `source: "manual"` in `scheduler_runs`.

---

## 3. Five User Roles & Demo Handles

All predefined handles share the presenter's private `DEMO_ACCESS_SECRET` in the enabled demo environment. Keep the secret off-screen during recording.

| Role | Demo handle(s) | Core responsibilities & strict server scope |
| --- | --- | --- |
| **Citizen** | `citizen`, `citizen2` | Submit hazard reports with photo + GPS/manual pin; view only own reports, tickets, proofs, timelines, and media; file complaints; request reopen on `closed` tickets. |
| **Verifier** | `verifier` | Independently approve/reject pending reports; review repair proofs (`proof_id`) and reopen requests (`reopen_id`) with mandatory reasons. Cannot be bypassed by staff. |
| **Department Staff** | `roads`, `drainage` | View only tickets assigned to own department; run transitions (`acknowledge` → `start` → `update`); upload after-repair photo and submit proof. Cannot approve or close own work. |
| **Supervisor** | `supervisor` | Monitor escalated tickets and complaint-linked tickets; reassign only eligible **escalated active** tickets (`assigned`, `acknowledged`, `in_progress`) to another active department (starts a new cycle & SLA). Complaint-only tickets are read-only for supervisors. |
| **Administrator** | `admin` | Manage departments (disable, no destructive delete), routing rules, SLA deadline rules, manual initial assignment for `unassigned` tickets, and manual escalation scheduler sweeps. |

---

## 4. Complete Live-Demo Sequence (Recommended Order)

Use separate browser profiles (or containers/devices) per role so session cookies do not overwrite each other. Never use `?preview=1` during a live persisted demo.

### Part A — Citizen submission (`citizen`)
1. Open https://civicshield-pwa.vercel.app/login and sign in as `citizen` (secret entered privately).
2. Navigate to **Report a hazard** (`/citizen/report`).
3. Select **Durgapur**, ward **`demo-1`**, category **Pothole**, and enter a clearly invented synthetic description.
4. Show location selection: tap **Use GPS location** (or demonstrate graceful fallback to manual pin with `accuracy_m: null` if denied/unavailable). Point out the OSM attribution and note that ward selection is manual (not authoritative polygon lookup).
5. Attach a small metadata-free synthetic hazard image (JPEG/PNG/WebP ≤ 3 MiB). Confirm the local preview renders.
6. Submit. Note the returned UUID reference and confirm it appears on `/citizen` as **Pending Review**.
7. *(Optional isolation check)* In a separate profile signed in as `citizen2`, confirm the report is absent.

### Part B — Independent verification & routing (`verifier`)
1. Sign in as `verifier` (`/verifier`).
2. Locate the pending report and load the report photo via **View report photo** (60-second signed URL).
3. Attempt to approve with a blank reason to show mandatory validation.
4. Enter a clear review reason and click **Approve & route**.
5. Show that atomic approval creates one hazard and one **Assigned** ticket routed deterministically to **Demo Roads** (`durgapur` + `demo-1` + `pothole`).

### Part C — Department execution & proof loop (`roads`, `drainage`, `verifier`)
1. *(Isolation check)* Briefly show `drainage` cannot see the Demo Roads ticket.
2. Switch to `roads` (`/staff`) and select the assigned ticket.
3. Point out the **Original report & location** summary, SLA due timestamps (local time with UTC tooltip), and transition-gated buttons.
4. Run **Acknowledge** → **Start work** → **Post update** with short notes. Notice staff has **no approve/close button**.
5. Upload a synthetic after-repair image, enter a repair description, and click **Upload & submit proof**. Ticket moves to **Proof Pending**.
6. Switch to `verifier`, select the **Proof Pending** ticket, inspect the submitted proof (`proof_id`) and photo link.
7. Click **Reject proof (return to In Progress)** with a reason. Return to `roads` to show the ticket is back in **In Progress** and the verifier rejection note is visible under **Submitted proof history**.
8. Have `roads` upload a second synthetic repair photo and resubmit. Have `verifier` click **Accept proof & close** with a reason. Ticket moves to **Closed**.

### Part D — Citizen closure tracking (`citizen`)
1. Refresh `/citizen` as `citizen` and click **View timeline** on the closed ticket.
2. Walk through:
   - Status summary, original report details, and signed photo link
   - **Repair proofs** showing both the rejected attempt and accepted proof
   - **Chronological audit timeline** (local time + UTC ISO reference lines)

---

## 5. Escalation, Complaint & Reopening Demonstration

### Reopening a closed ticket
1. As `citizen`, on the closed ticket detail page:
   - Log a **Complaint** (show it appears in the complaint history and is independent of SLA escalation).
   - Submit a **Request reopen** with a reason. Reload and confirm the form is replaced by *"A reopen request is awaiting review."* (no duplicate pending reopen allowed).
2. As `verifier`, select the **Closed** ticket, inspect `reopen_id`, and click **Approve reopen** with a reason.
3. Confirm the ticket returns to **In Progress** with fresh SLA deadlines while retaining all prior events and proofs in the audit timeline.

### Escalation & supervisor reassignment
1. Open the seeded historical overdue ticket (ending in `0001`) as `supervisor` (`/supervisor`).
2. Highlight that the red **Escalated** badge is **independent of workflow status** (`assigned` remains `assigned`).
3. Inspect the **Deadline escalations** cards showing `ACK` / `RESOLUTION`, `cycle`, and `source` (`cron` vs. `manual`).
4. As `admin` (`/admin`), click **Run escalation check (manual)** twice:
   - Each run records a distinct `run_id` with `source: "manual"`.
   - Rerun produces **`escalations_created: 0`** (no duplicate escalations per cycle/deadline).
5. As `supervisor`, demonstrate **Reassign escalated work** on an eligible escalated active ticket (note the current department is excluded from the dropdown; reassigning starts a new cycle with fresh SLA deadlines and requires fresh acknowledgement). Also point out that a complaint-only, non-escalated ticket grants supervisor visibility without reassignment rights.

### Admin routing & unassigned fallback
1. Show `/admin` summary stats, **Departments** (disable-only, no destructive delete), **SLA deadline rules** (low/medium/high), and **Routing rules** (exact city + ward + category match).
2. Explain that any approved report whose ward/category has no active rule lands in **Unassigned** until an admin manually assigns it under **Manual ticket assignment**.

---

## 6. Key Technical Highlights (For Mentor Q&A)

- **Atomic idempotent writes:** UUID-bearing mutations use server-side row locks and `operation_receipts` keyed by actor + `request_id` + payload hash. Identical retries return the original receipt; conflicting payloads return `409`.
- **Two-party closure:** Staff submit proof; only an independent verifier (`uploader_id !== verifier.id`) can accept proof and close a ticket.
- **Role-agnostic client:** Client hides irrelevant controls for usability, while server route handlers and service-only PostgreSQL RPCs re-verify session cookie, active identity, department scope, and ownership on every request.
- **Privacy & media hardening:** Private bucket, no public policies, magic-byte validation, 60-second signed links, no credentials or secrets in `NEXT_PUBLIC_*` or browser storage.
- **Timezone discipline:** All timestamps stored and audited in UTC ISO format; UI renders local timezone with hover tooltips and explicit UTC reference lines in the audit timeline.
- **Stale-response protection:** Ticket detail hook (`useTicketDetail`) binds responses to `(ticketId, revision, retry)` so rapid queue switching never flashes another ticket's evidence or review controls.

---

## 7. Known Limitations (State Truthfully)

- **Academic prototype:** Uses synthetic Durgapur/Bardhaman data, predefined handles, and a shared presenter access secret (not production Supabase Auth/OTP/OAuth).
- **No duplicate/ML matching:** Multimodal hazard deduplication and proximity clustering are deferred beyond v0.1.
- **No real municipal dispatch or notifications:** No email, SMS, or push alerts.
- **Free-tier constraints:** Supabase Free projects pause after 7 days of inactivity; Vercel Hobby caps function request bodies at 4.5 MB (enforced as 3 MiB image + 64 KiB multipart overhead).
- **Queue size:** Lists return at most 100 records; older actionable cases may be omitted until pagination and server-side filtering are implemented.
- **Manual ward lookup:** Interactive Leaflet map places a reference pin only; it does not perform authoritative polygon-to-ward lookup.
- **Short-lived image links:** Signed photo URLs expire after 60 seconds; the UI includes **Refresh link** and expiry recovery if an image fails to load.
- **Security hygiene on images:** Container markers/MIME bytes are checked server-side, but images are not re-encoded, EXIF-stripped, or malware-scanned in v0.1 — use synthetic images only.

---

## 8. Troubleshooting & Fallback Plan

| Symptom | Likely cause | Presenter action |
| --- | --- | --- |
| `503` on `/api/me` or login | `DEMO_ENABLED=false` or Supabase Free project paused | Wake the Supabase project in the dashboard; verify Vercel Production env vars (`DEMO_ENABLED=true`). |
| `429` on login | Login throttle triggered (per-handle/global quota) | Pause sign-in attempts for ~60 seconds before retrying. |
| Broken photo / expired image | 60-second signed URL expired | Click **Refresh link** next to the photo button. |
| Map tiles blank | School/demo Wi-Fi blocks OpenStreetMap tiles | Explain tiles are external reference only; type coordinates manually into **Latitude** / **Longitude** and continue. |
| `409 Conflict` on submit | Stale ticket state or reused `request_id` with edited body | Click **Refresh** to reload current ticket cycle/status before resubmitting. |
| Hosted app unreachable | Internet or hosting outage | Switch to the pre-built **local fallback** (`npm run start` + local Supabase stack per `docs/DEVELOPMENT.md`). As a last resort for UI walkthrough only, open `/citizen?preview=1` and explicitly state it is the *"Synthetic UI preview — no persistence"* mode. |

---

## 9. Related Docs

- [DEMO_CHECKLIST.md](DEMO_CHECKLIST.md) — Concise pre-presentation checklist
- [Deployment](DEPLOYMENT.md) — Hosted rollout, security gates, rollback, and shutdown
- [Development](DEVELOPMENT.md) — Local integration verification and workflow boundaries
- [API_CONTRACTS.md](API_CONTRACTS.md) · [SECURITY.md](SECURITY.md) · [VIVA_GUIDE.md](VIVA_GUIDE.md)
