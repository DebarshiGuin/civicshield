# Project overview

[Documentation](README.md) · [Role walkthrough](DEMO.md#role-walkthrough) · [Technical architecture](ARCHITECTURE.md)

## Problem statement

A resident who reports a pothole needs to know who took responsibility, when a repair is due and what evidence supports closure. CivicShield gives the resident a timeline and separates the department doing the work from the verifier who decides whether it is complete.

## Objectives

- Let residents submit a location and a photograph, then follow a case through review.
- Assign approved hazards to the responsible department and record missed deadlines.
- Require independent review of repairs and keep a path open for complaints and reopening.

## Scope and actors

The pilot covers 43 wards in Durgapur and 35 in Burdwan, West Bengal. The [category catalogue](../src/lib/categories.ts) offers 18 choices. Older cases can still display the retired “Other” category. Burdwan retains the internal identifier `bardhaman`.

The submitted pin determines the service area and ward. An ambiguous ward or missing rule sends the ticket to an administrator. The current pilot routes 15 categories per ward. Pipe leaks, fallen trees and unsafe public structures require manual assignment. See the [routing configuration](DATABASE.md#03-upgrade).

Anyone can browse published cases. Google sign-in creates a citizen account by default. The database owner [provisions authority roles](V02_BACKEND.md#first-administrator-and-staff) separately.

| Role | Responsibility |
| --- | --- |
| Citizen | Submit a report, follow its timeline, file a complaint or request reopening |
| Verifier | Review reports, publication choices, repair evidence and reopening requests |
| Department staff | Acknowledge assigned work, record progress and upload repair evidence |
| Supervisor | Review complaints and deadline misses, then transfer eligible escalated work when needed |
| Administrator | Assign unrouted work, manage departments, routing and deadlines, and run manual deadline checks |

## Case lifecycle

A rejected report retains the reason and creates no ticket. Approval preserves the original report and creates one hazard and one ticket. A verifier separately decides what can appear on the public map.

```mermaid
flowchart TD
  A[Citizen submits a report] --> B{Verifier decision}
  B -->|Reject| C[Record reason]
  B -->|Approve| D{Unique active route?}
  D -->|No| E[Administrator assigns ticket]
  D -->|Yes| F[Department receives ticket]
  E --> F
  F --> G[Staff acknowledge and start work]
  G --> H[Staff submit repair evidence]
  H --> I{Verifier accepts proof?}
  I -->|No| J[Continue work]
  J --> H
  I -->|Yes| K[Close ticket]
```

**After closure**, the citizen can request reopening. If a verifier approves, work resumes with the active department. If that department has retired, the administrator must reassign the ticket. Prior evidence and events stay in the timeline. A complaint alone does not reopen the ticket or change its deadlines.

## Accountability and SLA

The default service-level agreement (SLA) sets two deadlines for each priority.

| Priority | Acknowledge within | Resolve within |
| --- | ---: | ---: |
| Low | 48 hours | 14 days |
| Medium (default) | 24 hours | 7 days |
| High | 4 hours | 24 hours |

Each assignment stores the deadlines in force at that time. Every five minutes, PostgreSQL checks for missed deadlines, including actions completed late. A supervisor sees each miss once per cycle, alongside the current work status. An eligible transfer or approved reopening starts a new cycle and preserves the previous history.

## Install and reconnect

Open the [pilot](https://civicshield-pwa.vercel.app/) over HTTPS and choose **Install** if your browser offers it. On supported iPhones and iPads, use Safari’s **Share** menu and **Add to Home Screen**. The **Appearance** menu follows the device theme by default. **My profile** manages the citizen’s display name. **Preferences** sets the city and appearance used at sign-in.

Maps, evidence and submissions require connectivity. After the first visit, the app can show a retry page when the home page is unreachable. It does not cache cases or map tiles. Keep an interrupted form open, reconnect and check for a receipt before retrying. A matching retry in the same tab can reuse a request ID for up to an hour. Closing the tab can lose the draft. See [retry and privacy limits](SECURITY.md).

## Implementation status

This is an academic pilot with simulated departments and no municipal dispatch. Live processing depends on separately authorized operators. [Hosted sign-in, role and phone checks](DEMO.md) are separate from [automated verification](TESTING.md). Duplicate detection and notifications remain future work.
