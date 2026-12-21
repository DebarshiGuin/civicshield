# API contracts
Base /api, JSON UTF-8 unless multipart. Envelope {data:T} or {error:{code,message}}. No-store. Status 400 invalid, 401 unauthenticated, 403 role/origin, 404 scoped absence, 409 invalid transition/idempotency conflict, 413 size, 415 MIME, 429 login throttle (UNAVAILABLE with Retry-After), 503 config/DB unavailable. Source schemas in src/lib/contracts/index.ts. All POST/DELETE same-origin; never include role or owner in payload. UUID for IDs and request_id. Retry identical body/request_id only.

| Method/path | Input | Response data | Stage |
|---|---|---|---|
| GET health | none | {status:"ok",stage:"A"} (liveness only) | A |
| POST session | Login | Identity | A |
| DELETE session | none | {signedOut:true} | A |
| GET me | none | Identity | A |
| GET reports | none | Report[] max 100 | A |
| GET tickets | none | Ticket[] max 100 | A |
| GET catalog | none | Catalog | A |
| POST media | multipart purpose, ticket_id (blank for report), file | {id} | B |
| GET media/[id] | none | {url,expires_at} | B |
| POST reports | CreateReport | Report (201) | B |
| POST reports/[id]/review | Review | {report:Report,ticket:Ticket or null} | B |
| GET tickets/[id] | none | TicketDetail | B |
| POST tickets/[id]/assign | Assign | Ticket | B |
| POST tickets/[id]/work | Work | Ticket | B |
| POST tickets/[id]/proof | Proof | Ticket | B |
| POST tickets/[id]/proof-review | ProofReview (explicit proof_id) | Ticket | B |
| POST tickets/[id]/complaints | CitizenAction | {id} | B |
| POST tickets/[id]/reopen | CitizenAction | {id} | B |
| POST tickets/[id]/reopen-review | ReopenReview | Ticket | B |
| POST admin/departments | DepartmentUpsert | Department | B |
| POST admin/rules | RoutingUpsert | RoutingRule | B |
| POST admin/deadlines | DeadlineInput | Deadline | B |
| POST admin/scheduler | {} | {run_id,source:"manual",escalations_created} | B |

Stage B entries use authenticated handlers. The Stage A health value is retained for compatibility. Initial assignment is admin-only for unassigned tickets. A supervisor can use the same assignment payload to transfer escalated assigned, acknowledged or in-progress work to a different active department. Admin mutation contracts add optional id for upsert; no destructive delete, disable department. Deadline upsert by priority. GET catalog includes rules only for administrators. Admin and upload payloads have no request ID. Scheduler calls each produce a run record and deduplicate escalation effects.

TicketDetail contract contains ticket, original report, events, proofs, escalations, complaints and reopen requests. All child collections scoped by accessible ticket. Proof review must lock current pending proof; if replay identical receipt return prior response, else reject stale review. Use explicit proof_id and reopen_id to reject stale reviews. Report rejection no ticket. Timeline event kinds: assigned, report_approved, acknowledged, started, work_updated, proof_submitted, proof_accepted, proof_rejected, deadline_missed, complaint_created, reopen_requested, reopen_approved, reopen_rejected. Event descriptions must be display-safe, no private credentials. UUID reference can render shortened first 8 characters with full copyable ID.
