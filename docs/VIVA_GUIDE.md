# Viva preparation

Use this as a study outline, not a script to memorize. Be able to demonstrate the workflow and explain where each component is implemented. The project uses AI-assisted development; describe your own understanding, decisions and testing accurately.

## Project and workflow

**What problem does CivicShield solve?**  
It gives a hazard report a structured path from submission, verification and department assignment through repair evidence and independent closure, with a persistent audit trail.

**Who uses the application?**  
Citizens, verifiers, department staff, supervisors and administrators. Each role has a workspace and server-enforced permissions.

**Why separate a report, hazard and ticket?**  
The report retains the citizen's original evidence. The verified hazard represents the issue; the ticket represents responsibility and work. A rejected report produces no ticket. Today one report maps to one hazard; future duplicate matching may change that.

**How does automatic assignment work?**  
The database looks up the exact city, ward and category in routing rules. If the destination is missing or inactive, the ticket remains unassigned until an administrator assigns it.

**What prevents unsupported closure?**  
Staff submit a repair image and description. A verifier independently accepts or rejects the proof. Acceptance closes the ticket; rejection returns it to in progress.

**What happens after seven days?**  
For default medium-priority work, the assigned ticket has a 24-hour acknowledgement limit and a 168-hour resolution limit. Cron checks every five minutes and records missed deadlines without changing the repair status. Different priorities use configurable deadlines.

**Can a citizen complain or reopen?**  
A complaint grants oversight visibility. Reopening a closed ticket requires a separate request and verifier decision. Approval starts a new deadline cycle and retains historical proof and events.

## Technology

**Why use React and Next.js together?**  
React builds component-based interfaces. Next.js provides routing, rendering, builds and backend route handlers, so UI and API share one TypeScript project.

**Why TypeScript and Zod?**  
TypeScript checks types at development time. Zod validates untrusted runtime input and API responses; TypeScript alone cannot guarantee that a received JSON body is valid.

**Why PostgreSQL rather than storing everything in files?**  
Cases, users, departments and evidence have relationships and constraints. Database transactions ensure related changes succeed together, and indexes support queries.

**What does PostGIS do?**  
It adds geography types and spatial indexes. CivicShield stores WGS84 locations with a GiST index. Current routing uses exact rules, not nearest-neighbor matching.

**What does Supabase provide?**  
Managed PostgreSQL, PostGIS capability, private object storage, a data API and Cron. The application uses a server-side client instead of exposing its privileged database key to the browser.

**What are Leaflet and OpenStreetMap used for?**  
Leaflet renders an interactive map; OpenStreetMap provides map tiles. GPS or manual input saves coordinates. It does not verify municipal ward boundaries.

**Where are photos stored?**  
In the private `civicshield-media` bucket, with metadata and relationships in PostgreSQL. The server authorizes a short-lived signed link for viewing.

## Reliability and security

**What is an API?**  
A defined interface between software components. The browser calls the application's same-origin `/api` endpoints to get or change data. Responses use a consistent success/error structure.

**How does login work in this prototype?**  
Predefined handles and a private shared demo secret. A signed two-hour HttpOnly session cookie identifies the user; the server reloads their active identity and role. It is not public email, phone or OAuth authentication.

**Why not trust UI role checks?**  
A user can modify client requests. The server and database check authorization, identity, ownership and current workflow state independently.

**Why use transactions and row locking?**  
Approval creates report-related changes, hazard, ticket and audit events as one consistent operation. A lock prevents simultaneous incompatible transitions.

**What is idempotency?**  
A UUID request ID plus validated payload hash allows an identical retry to return the original result without duplicating a workflow operation. A conflicting payload using the same ID is rejected.

**What happens when the site is inactive?**  
Escalation is scheduled in PostgreSQL, independent of an open application page. A paused free-tier database can still prevent service; check availability before the live demo.

**How is a deadline escalated only once?**  
A unique ticket/cycle/deadline combination prevents repeated sweeps from creating duplicate escalation records. Manual and automatic runs share the same transactional logic.

**How is code deployed?**  
GitHub Actions tests application and database changes; Vercel's native Git integration deploys reviewed main commits. Database migrations are applied separately after checking the target and migration history.

## Validation and future work

**What has actually been tested?**  
The release audit records 41 unit tests, 19 Playwright checks, 40 pgTAP checks and 141 real HTTP integration checks. The disposable stack also exercises automatic Cron and a persistent five-role browser workflow. See [testing evidence](TESTING.md); do not describe fixture previews as persistent tests.

**What are the limitations?**  
Synthetic data and shared demo credentials, newest-100 record lists, no real municipal dispatch, no multimodal duplicate matching, limited image validation, and physical-device and broader production validation still required.

**What would you develop next?**  
Real authentication and access policies, pagination and actionable filters, privacy-safe image handling and physical-device testing, followed by tested multimodal duplicate matching and authorized municipal integrations.

For source details, use [architecture](ARCHITECTURE.md), [API reference](API_CONTRACTS.md) and [database design](DATABASE.md). For the live walkthrough, use the [demonstration guide](MENTOR_DEMO.md).
