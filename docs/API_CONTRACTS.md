# API reference
Base /api, JSON UTF-8 unless multipart. Envelope {data:T} or {error:{code,message}}. No-store. Status 400 invalid, 401 unauthenticated, 403 role/origin, 404 scoped absence, 409 invalid transition/idempotency conflict, 413 size, 415 MIME, 429 map quota (RATE_LIMITED with Retry-After), 503 config/DB unavailable. Source schemas: [`src/lib/contracts/index.ts`](../src/lib/contracts/index.ts). See the [permission and transition definitions](../src/lib/contracts/permissions.ts). All POST/PATCH/DELETE same-origin; never include role or owner in payload. UUID for IDs and request_id. Retry identical body/request_id only.

| Method/path | Input | Response data |
|---|---|---|---|
| GET health | none | {status:"ok",stage:"A"} (liveness only) |
| GET auth/google | optional next | 303 to Supabase Auth |
| GET auth/callback | Supabase redirect with flow and code | 303 to safe destination |
| GET public/service-areas | none | ServiceArea[] |
| GET public/hazards | city, bbox, optional category, status, cursor, limit | {items:PublicHazard[],next_cursor:string or null} |
| DELETE session | none | {signedOut:true} |
| GET me | none | Identity |
| GET reports | optional cursor, limit, status | Report[] |
| GET tickets | optional cursor, limit, status | Ticket[] |
| GET catalog | none | Catalog |
| POST media | multipart purpose, ticket_id (blank for report), file | {id} |
| GET media/[id] | none | {url,expires_at} |
| POST reports | CreateReport | Report (201) |
| POST reports/[id]/review | Review including publish_public boolean | {report:Report,ticket:Ticket or null} |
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

## Integration

Start Google login with a top-level navigation. An invalid callback redirects to the login error screen (303). Client errors keep the JSON error contract on data routes. Server failures include an opaque X-Request-Id. POST session is retired (405). Use the canonical origin in [the setup guide](V02_BACKEND.md). For reports send `unmapped` as the ward. Only the database determines coverage and ward. Outside or disabled returns 400. Review requires an explicit `publish_public` flag. Rejections must set it false. Omit it for proof and reopening.

For the public map pass e.g. `?city=durgapur&bbox=87.2,23.4,87.4,23.6&limit=100`. Supply west,south,east,north with positive width and height up to one degree each. Filters use Category and TicketStatus. An empty page has no continuation. Consult reporting_enabled separately. Check 429 Retry-After and handle 503 as unavailable.

All lists above with a cursor accept 1–100 items (default 100), newest first. Pass the opaque cursor back with the same filters. The authenticated lists preserve the original data arrays. Read the optional `X-Next-Cursor` response header before decoding JSON. Use ReportStatus for reports and TicketStatus or `reopen_pending` for tickets. Restart pagination after a filter or role change. Ticket list rows may also carry category, city and ward. These come from the scoped hazard join. Proof, pending reopen and closed history each have their own cursor. A ticket can appear in both reopening and closed results. Authority responses omit citizen account IDs. Report rows may include ticket_id and public_id for scoped navigation.

All workflow endpoints are implemented and require an authorized session. The original health marker is retained for compatibility: it is a liveness probe, not a database-readiness test. Initial assignment is admin-only for unassigned tickets. A supervisor can use the same assignment payload to transfer escalated assigned, acknowledged or in-progress work to a different active department. Admin mutation contracts add optional id for upsert; no destructive delete, disable department. Deadline upsert by priority. GET catalog includes rules only for administrators. Admin and upload payloads have no request ID. Scheduler calls each produce a run record and deduplicate escalation effects.

TicketDetail contract contains ticket, original report, events, proofs, escalations, complaints and reopen requests. All child collections scoped by accessible ticket. Proof review must lock current pending proof; if replay identical receipt return prior response, else reject stale review. Use explicit proof_id and reopen_id to reject stale reviews. Report rejection no ticket. Timeline event kinds: assigned, report_approved, published, publication_withdrawn, acknowledged, started, work_updated, proof_submitted, proof_accepted, proof_rejected, deadline_missed, complaint_created, reopen_requested, reopen_approved, reopen_rejected. Event descriptions must be display-safe, no private credentials. UUID references may be shortened in the interface while retaining the full identifier.

## Request and response example

With an authenticated citizen session, upload the report photo first (`POST /api/media`, form fields `purpose=report`, blank `ticket_id`, and `file`). Use the media ID returned by that upload in the report request. Example shape for a synthetic case:

```json
{
  "request_id": "550e8400-e29b-41d4-a716-446655440000",
  "city": "durgapur",
  "ward": "unmapped",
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

## Account and moderation changes in 0.3

- GET /api/profile returns the current name, verified email, role, preferred city, appearance and configured flag. PATCH accepts name alone or city and appearance together. The full three-field request remains valid for existing clients. Authority names are read-only. Neither method accepts an ID. Ordinary citizen sign-in goes to the map. A safe report destination survives the redirect.
- GET reports and tickets accept optional q (100 characters), category, day (submission date in India), stage (report or ticket status), view (overdue, escalated or reassignable) and sort (latest, oldest, status or updated). Staff use escalation and next-deadline order. Search is scoped before pagination. A changed filter invalidates its cursor. Use the current category catalogue for new reports. Historical other remains readable.
- Report approval can add correction with category and reason. The immutable report keeps the submitted value. With publish_public true, optional publication contains precision (exact, generalised or withheld), a moderator-written summary and photo. Without publication the existing generalized marker contract applies. No summary or original media is copied. Rejections cannot publish or correct.
- A null photo withholds it. An empty array explicitly approves an unmasked derivative. Each of up to 24 opaque rectangles has integer x, y, width and height in thousandths of the upright frame. POST /api/media/preview accepts id and masks for verifier review and returns WebP. Approving a pending proof may include repair_photo masks only on an active reviewed publication.
- GET /api/public/hazards/[id] returns the strict PublicDetail projection. Append /photo or /repair for approved WebP bytes. Details use the map quota. Public derivatives use a separate fixed minute budget of 24 per client and 120 globally. Verifier previews have a separate 60 per account and 120 globally. Unavailable publications or withheld images return 404. All responses are no-store. Use /hazards/[id] for sharing. No exact location or photograph is inferred from historical approval.

### Stability and retry contracts

- Private requests may send `X-Civic-Actor` with the identity last observed on this tab. A mismatch returns 403. The server always resolves the authenticated actor independently.
- Admin catalog responses include configured wards. A ward route must match its city. A corrected category determines routing and search, while the original submission and correction reason remain available to authorized viewers.
- Approval of a reopen request with a retired destination moves the case to unassigned for audited administrator assignment. A fresh deadline cycle starts at assignment.
- GET `/api/cron/media` accepts only the scheduler bearer secret. See [retention and retry behavior](V02_BACKEND.md#abandoned-uploads).
