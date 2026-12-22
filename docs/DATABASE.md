# Database
Apply all SQL files in supabase/migrations in filename order. Apply once in order. Seed only a clean, isolated demo database. The guarded seed detects recognized prior records and refuses incompatible contents. All app tables RLS on, anonymous/authenticated grants revoked; server-only service_role bypass is explicitly controlled by DAL. Bucket private, no public policies.

```mermaid
erDiagram
  departments ||--o{ demo_identities : employs
  departments ||--o{ routing_rules : receives
  demo_identities ||--o{ reports : submits
  reports ||--o| hazards : originates
  hazards ||--o| tickets : generates
  departments o|--o{ tickets : assigned
  demo_identities ||--o{ media : uploads
  media o|--o| reports : illustrates
  tickets ||--o{ proofs : documents
  media ||--o| proofs : illustrates
  tickets ||--o{ ticket_events : records
  tickets ||--o{ escalations : raises
  tickets ||--o{ complaints : receives
  tickets ||--o{ reopen_requests : receives
  demo_identities ||--o{ operation_receipts : requests
```

- reports store immutable original evidence and review metadata. WGS84 geography generated from lon/lat with GiST; hazard copies geography. One original report per hazard for v0.1; duplicate matching and linking multiple reports to a hazard require future schema/workflow changes. Seed historical fixture has null photo; all API-created reports require owned existing report-purpose media.
- Exact normalized ward (demo-1 with exact match); unknown category/ward route goes manual. active department required. unique city/ward/category.
- tickets snapshot assigned_at and deadlines; priority defaults medium. cycle increments on escalated transfers and approved reopen; assign/reopen resets deadlines as specified by current configuration. For initial reopen from closed, set status in_progress, assigned_at=now, acknowledged_at=now, closed_at=null, new dues and escalated=false. Preserve all historical events and escalations.
- media object key uploader UUID/media UUID.extension. Storage bucket civicshield-media. validates actual MIME signature, byte count and object existence, cleans orphan upload on failure. No direct signed uploads for demo; route takes <=3 MiB image. Proof must reference same ticket, uploader and purpose.
- proofs have one pending per ticket; reviewer distinct from uploader. complaints independent of scheduler; reopen unique pending ticket. Scheduler runs table records source and results. Operation receipts uniquely key actor/request UUID plus hash; replay same body returns original response, mismatched body conflicts.
- RPC writes: lock report/ticket and relevant proof; verify actor identity and role, scope, current status, media metadata and storage.objects existence; use single transaction for transition+event+receipt. Escalation job locks candidate tickets, records unique (ticket,cycle,deadline_kind), updates flag and inserts event only when insertion succeeds. Late acknowledgement/closure must still count as missed when timestamp exceeds due; scheduler check both active and historical timestamps. Ignore unassigned; no status replacement. Cron calls same function as manual run with source parameter server-set. The civicshield-deadlines job runs every five minutes. Archived cycle timestamps are checked without changing the new cycle flag.

## Table groups

| Group | Tables | Purpose |
| --- | --- | --- |
| Identity and configuration | demo_identities, departments, routing_rules, deadline_rules | Actor roles, department scope, routing and priority parameters |
| Case data | reports, hazards, tickets | Original submission, verified hazard, assigned repair work |
| Evidence | media, proofs | Private object metadata and proof review |
| History and oversight | ticket_events, escalations, complaints, reopen_requests | Audit trail, SLA misses, citizen feedback and reopen decisions |
| Reliability | operation_receipts, scheduler_runs | Retry-safe workflow operations and persistent job results |

PostGIS stores locations as WGS84 geography. UTC timestamps record when state changes occurred; the UI formats them for local time. Table definitions and constraints are maintained in the [four ordered migrations](../supabase/migrations).

See [development](DEVELOPMENT.md) for disposable database setup and [deployment](DEPLOYMENT.md) for safe migration verification on a hosted project.
