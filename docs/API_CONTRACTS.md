# API reference
Base /api, JSON UTF-8 unless multipart. Envelope {data:T} or {error:{code,message}}. No-store. Status 400 invalid, 401 unauthenticated, 403 role/origin, 404 scoped absence, 409 invalid transition/idempotency conflict, 413 size, 415 MIME, 429 login throttle (UNAVAILABLE with Retry-After), 503 config/DB unavailable. Source schemas: [`src/lib/contracts/index.ts`](../src/lib/contracts/index.ts). See the [permission and transition definitions](../src/lib/contracts/permissions.ts). All POST/DELETE same-origin; never include role or owner in payload. UUID for IDs and request_id. Retry identical body/request_id only.

| Method/path | Input | Response data |
|---|---|---|---|
| GET health | none | {status:"ok",stage:"A"} (liveness only) |
| POST session | Login | Identity |
| DELETE session | none | {signedOut:true} |
| GET me | none | Identity |
| GET reports | none | Report[] max 100 |
| GET tickets | none | Ticket[] max 100 |
| GET catalog | none | Catalog |
| POST media | multipart purpose, ticket_id (blank for report), file | {id} |
| GET media/[id] | none | {url,expires_at} |
| POST reports | CreateReport | Report (201) |
| POST reports/[id]/review | Review | {report:Report,ticket:Ticket or null} |
| GET tickets/[id] | none | TicketDetail |
| POST tickets/[id]/assign | Assign | Ticket |
| POST tickets/[id]/work | Work | Ticket |
| POST tickets/[id]/proof | Proof | Ticket |
| POST tickets/[id]/proof-review | ProofReview (explicit proof_id) | Ticket |
| POST tickets/[id]/complaints | CitizenAction | {id} |
| POST tickets/[id]/reopen | CitizenAction | {id} |
| POST tickets/[id]/reopen-review | ReopenReview | Ticket |
| POST admin/departments | DepartmentUpsert | Department |
| POST admin/rules | RoutingUpsert | RoutingRule |
| POST admin/deadlines | DeadlineInput | Deadline |
| POST admin/scheduler | {} | {run_id,source:"manual",escalations_created} |

All workflow endpoints are implemented and require an authorized session. The original health marker is retained for compatibility: it is a liveness probe, not a database-readiness test. Initial assignment is admin-only for unassigned tickets. A supervisor can use the same assignment payload to transfer escalated assigned, acknowledged or in-progress work to a different active department. Admin mutation contracts add optional id for upsert; no destructive delete, disable department. Deadline upsert by priority. GET catalog includes rules only for administrators. Admin and upload payloads have no request ID. Scheduler calls each produce a run record and deduplicate escalation effects.

TicketDetail contract contains ticket, original report, events, proofs, escalations, complaints and reopen requests. All child collections scoped by accessible ticket. Proof review must lock current pending proof; if replay identical receipt return prior response, else reject stale review. Use explicit proof_id and reopen_id to reject stale reviews. Report rejection no ticket. Timeline event kinds: assigned, report_approved, acknowledged, started, work_updated, proof_submitted, proof_accepted, proof_rejected, deadline_missed, complaint_created, reopen_requested, reopen_approved, reopen_rejected. Event descriptions must be display-safe, no private credentials. UUID references may be shortened in the interface while retaining the full identifier.

## Request and response example

With an authenticated citizen session, upload the report photo first (`POST /api/media`, form fields `purpose=report`, blank `ticket_id`, and `file`). Use the media ID returned by that upload in the report request. Example shape for a synthetic case:

```json
{
  "request_id": "550e8400-e29b-41d4-a716-446655440000",
  "city": "durgapur",
  "ward": "demo-1",
  "category": "pothole",
  "description": "Synthetic example: damaged road surface",
  "location": {
    "latitude": 23.52,
    "longitude": 87.31,
    "source": "manual",
    "accuracy_m": null
  },
  "photo_id": "550e8400-e29b-41d4-a716-446655440001"
}
```

The UUIDs above are illustrative: the media ID must exist and belong to the signed-in actor. A GPS location requires a positive accuracy estimate; a manual location must use null accuracy.

An unauthenticated protected request returns HTTP 401 with a response of this form:

```json
{"error":{"code":"UNAUTHENTICATED","message":"Sign in required"}}
```

Consult [Security](SECURITY.md) for role and ownership restrictions. Retrying a request with an operation receipt requires the original request ID and identical validated payload. For a changed submission use a new request ID.
