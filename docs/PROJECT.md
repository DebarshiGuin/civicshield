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

CivicShield supports Durgapur and Burdwan with owner-approved service boundaries. The [catalogue](../src/lib/categories.ts) groups 18 choices by roads, water, electrical and other public infrastructure. The old Other category remains readable on historical records. Visitors see reviewed public content only. The server determines report coverage and routing from the submitted pin.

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

The migration initializes three priority levels:

| Priority | Acknowledge within | Resolve within |
| --- | ---: | ---: |
| Low | 48 hours | 336 hours (14 days) |
| Medium (default) | 24 hours | 168 hours (7 days) |
| High | 4 hours | 24 hours |

Deadlines are stored as snapshots when work is assigned. The database scheduler checks every five minutes. Each missed acknowledgement or resolution is recorded once per ticket cycle and appears to the supervisor, without replacing the workflow status. Late actions still count as misses. An eligible transfer or approved reopening begins a new cycle while retaining the prior audit history.

## Implementation status

- Implemented: five workspaces, persistent reports, private photos, verification, deterministic routing, work updates, proof review, closure, complaints, reopening, supervisor transfers, SLA escalation and admin configuration.
- Release gates include Google sign-in, owner-approved coverage and separate physical-device acceptance. See [operations](V02_BACKEND.md) and [testing](TESTING.md).
- CivicShield has no municipal dispatch integration. Multimodal duplicate detection and notification delivery remain outside this milestone.
