# Changelog

## 0.3.2 — Stability and evidence handling

[Release tag](https://github.com/DebarshiGuin/civicshield/tree/v0.3.2) · [Merged changes](https://github.com/DebarshiGuin/civicshield/pull/22) · [CI results](https://github.com/DebarshiGuin/civicshield/actions/runs/52520132341)

- Revalidate map content after backgrounding, keep selection and zoom stable and support keyboard cycling of overlapping pins.
- Protect in-flight and unsaved evidence, tie publication to the current preview and reconcile matching retries after reload.
- Separate profile and preference writes, retain authorized rows on pagination errors and distinguish missed deadlines from active overdue work.
- Recover reopened cases with retired departments through manual assignment. Validate wards, preserve correction reasons and bound cleanup of abandoned uploads.
- Apply shared interaction timings and reduced motion. [Migration 11 and scheduler setup](DEPLOYMENT.md) are required.

## 0.3.1 — Reporting and account usability

- Restore the dark tile filter, remember zoom per city and retry missing tiles without resetting the map.
- Separate Profile and Preferences, reserve account space while checking the session and improve keyboard navigation.
- Require a category, tuck manual coordinates beneath the pin picker and offer camera or gallery for hazard and repair evidence.
- Add a first-report shortcut and use day/month/year timestamps. No migration, dependency or infrastructure changes.

## 0.3.0 — Accounts, reporting and public cases

- Personal display names, preferred city and appearance with Google-only access.
- Grouped categories, documented corrections and ward routing. Existing category IDs remain readable.
- Moderated public records, opt-in pin precision, server-rendered redactions and independently approved repair photos.
- Scoped queue search, account menus, local coordinate lookup and adaptive image preparation.
- Requires both migrations dated 20261226. See [cutover and recovery](DEPLOYMENT.md).

## 0.2.2 — Map and workspace usability

- Appearance menu, category markers, loaded-result clusters, a map key and per-tab filters.
- Four-part reporting form with draft exit warnings, preview, searchable case lists and on-demand photo comparison.
- Deadline ordering for staff, wider ticket searches and task-specific administrator views.
- Standalone installation metadata and a network-only home fallback. No API or migration changes.

## 0.2.1 — Pilot maintenance

- Explicit hazard pins, mobile photo preparation, filled button contrast and keyboard access to long department lists.
- Independent review queues, contextual ticket lists and evidence before assignment. Success messages survive refresh.
- Account write limits, independent area quotas, safe diagnostics and sign-in recovery. Apply [migration eight](DATABASE.md) before updating the app.

## 0.2.0 — Academic pilot

- Full-width shared navigation, neutral light and dark themes, accessible mobile dialogs and a map-first split view.
- Searchable routing rules, shared queue controls, side-by-side pin and photo entry, and clearer ticket timelines.
- Owner activation checks for both AMRUT city boundaries, the 78 wards, 312 routes and the latest scheduler receipt.

- Public city map with category and status filters, generalized coordinates and explicit publication.
- Google PKCE sessions, audited account provisioning and protected citizen and authority routes.
- Private image normalization, server-side geographic checks, manual routing fallback and paginated queues.
- Preserved ticket milestones and audit history. See [cutover prerequisites](V02_BACKEND.md).

## 0.1.0 — Academic prototype (21–22 December 2026)

### Foundation
- Locked Next.js, React and TypeScript stack; relational schema with PostGIS, private evidence storage and synthetic demo records.
- Signed demo sessions, scoped read APIs, shared validation contracts, CI checks and frontend shell.

### Reporting and workflow
- Five role-based dashboards, location picker, photo uploads, persistent hazard reports and independent verification.
- Automatic rule-based department assignment, audited work updates, repair proof review, closure, complaints and reopening.
- Transactional workflow operations, request-ID receipts, login throttle, private signed media links and role/department access checks.
- Configurable deadlines, database-scheduled escalation, supervisor reassignment and administration.

### Integration and release
- Hosted environment checks, guarded seed, security headers and complete integration testing with a disposable Supabase stack.
- Responsive dashboard polish, media link refresh and improved timeline/readiness controls.
- Vercel Git deployment and release rehearsal documentation. See [test evidence](TESTING.md).
- Project-facing documentation reorganized independently of the application source.

Implementation history is preserved in the [development archive](archive/README.md) and the repository's commit history.
