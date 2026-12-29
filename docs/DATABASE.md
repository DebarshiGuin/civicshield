# Database

Apply [migrations](../supabase/migrations/) in filename order following the [deployment guide](DEPLOYMENT.md). Only the isolated test harness uses synthetic seed data.

Application tables have row-level security enabled. Anonymous and authenticated roles have no direct table grants. The server checks the caller’s scope before using service credentials. Evidence stays in a private bucket.

```mermaid
erDiagram
  departments o|--o{ demo_identities : employs
  departments ||--o{ routing_rules : receives
  demo_identities ||--o{ reports : submits
  reports ||--o| hazards : originates
  hazards ||--o| publications : moderates
  demo_identities ||--o| preferences : saves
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

- reports store immutable original evidence and review metadata. WGS84 geography generated from lon/lat with GiST; hazard copies geography. One original report per hazard for v0.2; duplicate matching and linking multiple reports to a hazard require future schema/workflow changes. All submitted reports require existing report media owned by the citizen.
- PostGIS checks the submitted point against an enabled city polygon and derives the ward. Only a unique ward match with an active city/ward/category rule routes automatically. Other accepted reports require manual assignment.
- tickets snapshot assigned_at and deadlines; priority defaults medium. cycle increments on escalated transfers and approved reopen; assign/reopen resets deadlines as specified by current configuration. An approved reopen returns to in_progress with a new acknowledgement and new deadlines when the original department remains active. An inactive department requires manual assignment under the recovery path below. Preserve all historical events and escalations.
- media object key uploader UUID/media UUID.extension. Storage bucket civicshield-media. Checks include the MIME signature, byte count and object existence. Abandoned objects have a separate retirement process. The server decodes a single frame up to 24 megapixels and strips metadata. Both input and stored image are limited to 2 MiB for new uploads. The 3 MiB bucket ceiling remains for legacy objects. Proof must reference same ticket, uploader and purpose.
- proofs have one pending per ticket; reviewer distinct from uploader. complaints independent of scheduler; reopen unique pending ticket. Scheduler runs table records source and results. Operation receipts uniquely key actor/request UUID plus hash; replay same body returns original response, mismatched body conflicts.
- RPC writes: lock report/ticket and relevant proof; verify actor identity and role, scope, current status, media metadata and storage.objects existence; use single transaction for transition+event+receipt. Escalation job locks candidate tickets, records unique (ticket,cycle,deadline_kind), updates flag and inserts event only when insertion succeeds. Late acknowledgement/closure must still count as missed when timestamp exceeds due; scheduler check both active and historical timestamps. Ignore unassigned; no status replacement. Cron calls same function as manual run with source parameter server-set. The civicshield-deadlines job runs every five minutes. Archived cycle timestamps are checked without changing the new cycle flag.

## v0.2 additions

- `20261224000100_accounts.sql` links application identities to verified Auth UUIDs. The existing `demo_identities` name and primary keys preserve historical references. Unlinked accounts are disabled. All prior cases, departments and routing rules are archived. The scheduler ignores archived tickets. Review this classification with the owner before cutover.
- `20261224000200_areas_map_queues.sql` adds disabled service areas, optional verified ward polygons, rate windows and cursor-based queues. Map queries filter on the generalized publication point only. An approval without publication creates a private case.
- `20261224000300_backend_audit.sql` updates the Burdwan label, separates archived and live unique keys, guards department deactivation, narrows direct grants and adds owner-only publication withdrawal. See [operational checks](V02_BACKEND.md#owner-only-coverage-procedure).
- 20261225000100_pilot_limits.sql adds transaction-scoped write quotas, an uploader/time index, separate availability windows, department name snapshots for new assignments and a scoped hazard join for ticket lists. Existing event text stays unchanged.

At pilot scale one global minute counter serializes requests within each public resource. Visibility checks, per-owner counts and history joins grow with retained records. Search and ordering run within the actor scope before pagination. Text scans and activity ordering can become expensive. Before expanding the pilot, measure lock waits, query plans, Storage growth and stale reservations. Review foreign keys and index usage with representative data before adding or dropping indexes.
- The database owner manages authority roles through `civic_private.provision`. Audit snapshots stay in `civic_private.account_audit`. Follow the [operator guide](V02_BACKEND.md).

## Table groups

| Group | Tables | Purpose |
| --- | --- | --- |
| Identity and configuration | demo_identities, departments, routing_rules, deadline_rules | Actor roles, department scope, routing and priority parameters |
| Case data | reports, hazards, tickets | Original submission, verified hazard, assigned repair work |
| Evidence | media, proofs | Private object metadata and proof review |
| History and oversight | ticket_events, escalations, complaints, reopen_requests | Audit trail, SLA misses, citizen feedback and reopen decisions |
| Reliability | operation_receipts, scheduler_runs | Retry-safe workflow operations and persistent job results |

PostGIS stores locations as WGS84 geography. UTC timestamps record when state changes occurred; the UI formats them for local time. Table definitions and constraints are maintained in the [eleven ordered migrations](../supabase/migrations).

See [development](DEVELOPMENT.md) for disposable database setup and [deployment](DEPLOYMENT.md) for safe migration verification on a hosted project.

## 0.3 upgrade

1. 20261226000100_categories.sql appends fourteen enum values. Commit before the next migration.
2. 20261226000200_moderation.sql installs self-service preferences, private publication decisions, scoped queries and reviewed public derivatives. New RPCs are service-role only. Publishing, correcting the category and assigning the ticket remain inside the locked workflow and operation receipt. Exact markers use the reviewed point, generalized markers use a 0.005° grid, withheld points are null and absent from map results.

The upgrade retains existing routes and copies matching active ward assignments for the academic pilot. Roads and Public Works receives damaged roads, footpaths, signs, obstructions and facilities alongside potholes. Sewerage and Sanitation adds sewage overflow and garbage to manholes. Drainage adds waterlogging to blocked drains. Electrical Maintenance adds poles, streetlights and signals to exposed wiring. Verify 15 configured routes per ward (645 Durgapur and 525 Burdwan). Pipe leaks, fallen trees and unsafe structures require audited manual assignment until the owner establishes a suitable route. These choices describe simulated departments only.


## Stability upgrade from v0.3.1

[Migration 11](../supabase/migrations/20261228000100_stability.sql) applies in one transaction. It leaves existing reports, users, audit rows, boundaries, routes and SLA settings intact.

- The profile RPC locks the actor and changes only the supplied section. A name edit alone creates no preference record. Older clients can still submit all three fields together.
- Category filters use the approved hazard category when present. Search matches either category. Reports retain the submitted category. New correction events include the full reason. Previously truncated reasons cannot be reconstructed from the events.
- The admin catalogue returns configured city and ward pairs. Rule writes lock and validate the exact pair against the ward registry. Historical rules remain readable. An invalid pair must be corrected before saving.
- Reopening with a retired department snapshots the completed cycle in `civic_private.past_cycles`, records an audited manual-routing decision and clears active assignment, due dates and public repair approval. The ticket enters `unassigned`. Initial assignment by an administrator starts deadlines for that reserved next cycle. Prior proofs, assignment events and escalation history remain.
- The five-minute sweep excludes fully recorded misses before locking. It still checks late completions and archived cycles and retains the unique escalation constraint. [Plan tests](../tests/integration/plans.mjs) compare the old and new functions on 2,000 disposable tickets with 12,000 recorded misses.
- `media.cleanup_after` tracks retry eligibility. The service-only retirement and completion RPCs use row locks, check both references and verify Storage absence before deleting metadata. See [retention](V02_BACKEND.md#abandoned-uploads).
