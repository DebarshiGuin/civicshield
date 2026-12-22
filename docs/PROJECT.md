# Project overview

## Problem statement

Reporting a public infrastructure hazard does not guarantee that it will be examined, assigned, repaired or tracked. A report may remain pending, be sent to an unsuitable department, or be marked resolved without evidence. CivicShield models the complete reporting and accountability process in a single web application.

## Objectives

1. Accept a structured, location-based hazard report with photographic evidence.
2. Separate report verification from department repair work.
3. Assign approved hazards using configurable rules, with a manual fallback.
4. Track responsibility, service-level deadlines and the history of each case.
5. Require independent review of repair evidence before closure.
6. Provide complaint, reopening and escalation mechanisms for unresolved problems.

## Scope and actors

The v0.1 prototype uses synthetic wards and department data for Durgapur and Bardhaman. Supported categories are pothole, manhole, drain, wiring and other. The map provides a reference pin; ward selection is manual.

| Actor | Responsibilities |
| --- | --- |
| Citizen | Submit reports, track own cases, raise complaints and request reopening |
| Verifier | Approve/reject reports, review repair proof and reopening requests |
| Department staff | Acknowledge assigned work, record progress and submit repair evidence |
| Supervisor | Inspect escalations and complaint-linked tickets; transfer eligible escalated active work |
| Administrator | Manage departments, routing and SLA rules; initially assign unassigned work; trigger manual deadline checks |

## Case lifecycle

```mermaid
flowchart TD
  A[Citizen submits report and photo] --> B[Verifier reviews report]
  B -->|Reject| C[Rejected report with reason]
  B -->|Approve| D[Create hazard and ticket in transaction]
  D --> E{Matching active department?}
  E -->|Yes| F[Assigned]
  E -->|No| U[Unassigned]
  U -->|Admin assigns| F
  F --> G[Acknowledged]
  G --> H[In progress]
  H --> I[Proof pending]
  I -->|Reject proof| H
  I -->|Accept proof| J[Closed]
  J --> K[Citizen requests reopening]
  K -->|Verifier approves| H
  K -->|Verifier rejects| J
```

A report and ticket are separate records. Rejected reports do not create tickets. Approval preserves the original report and creates one hazard and one ticket. Only the verifier can accept proof and close work; staff cannot close their own tickets. A complaint does not automatically reopen a ticket or change its deadline status.

## Accountability and SLA

The seed defines three priority levels:

| Priority | Acknowledge within | Resolve within |
| --- | ---: | ---: |
| Low | 48 hours | 336 hours (14 days) |
| Medium (default) | 24 hours | 168 hours (7 days) |
| High | 4 hours | 24 hours |

Deadlines are stored as snapshots when work is assigned. The database scheduler checks every five minutes. Each missed acknowledgement or resolution is recorded once per ticket cycle and appears to the supervisor, without replacing the workflow status. Late actions still count as misses. An eligible transfer or approved reopening begins a new cycle while retaining the prior audit history.

## Implementation status

- Implemented: five workspaces, persistent reports, private photos, verification, deterministic routing, work updates, proof review, closure, complaints, reopening, supervisor transfers, SLA escalation and admin configuration.
- Deployed: Next.js on Vercel and a dedicated hosted Supabase database. The owner has reported completing a hosted core workflow. Disposable integration testing and public-page checks are recorded in [Testing](TESTING.md). A fresh authenticated hosted rehearsal and physical-device acceptance must be checked separately.
- Not a production municipal service: no real government integration, notification delivery or field-study results. The demo uses shared-secret authentication.

## Further work

1. Replace the demo identities with real user authentication, account recovery and least-privilege database/storage policies.
2. Implement scoped pagination and server-side pending-queue filters: current lists return up to 100 records and can omit older actionable cases.
3. Validate GPS, physical camera, connectivity and accessibility on actual devices; conduct an authorized pilot before collecting real personal data.
4. Add image metadata stripping, safer image processing and scheduled abandoned-upload maintenance.
5. Research and evaluate multimodal duplicate detection (location, text and images), including false merges and verifier override. It is not part of v0.1.
6. Add notification and ward-boundary integrations only after defining requirements and permissions.

See [architecture](ARCHITECTURE.md) for the implementation and [security](SECURITY.md) for production prerequisites.
