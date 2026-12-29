# Master specification

The original academic demonstration covered Durgapur and Burdwan with sample wards and simulated departments. The team planned the demonstration for 22 December 2026 and the mentor review for 23 December.

## Vertical slice
1. Citizen signs in with configured access secret and predefined handle; submits required photo, category, city, ward, description, GPS accuracy or manual pin. Report UUID is reference. Own reports and tickets only.
2. Verifier approves/rejects with reason. Atomic approval creates one hazard and ticket per original report; configurable exact city/ward/category routing; missing/inactive route means unassigned. Preserve reports. Later matching explicitly excluded.
3. Department staff only sees its assigned tickets. Acknowledge then start and update work. Assignment snapshots deadline rule; medium 24h acknowledgement and 168h resolution from assignment. UTC.
4. Cron checks missed ack/resolution deadlines and records one escalation per ticket cycle and deadline. Manual demo run shares same logic and is visibly differentiated. Complaints independent of escalation. Supervisor sees escalations.
5. Staff uploads valid after-photo and work description; independent verifier reviews proof. Only acceptance closes. Rejection returns to in progress. Citizen sees audit timeline and can request reopening; verifier reviews request.
6. Admin manages departments, routing and deadline configuration. No external notifications, no real municipal claims, no OAuth/email/SMS, no ML or duplicate matching.

## Scope by phase

Stage A covered the schema, seed data, authentication, read APIs, shared contracts, CI and documentation. The frontend used explicit fixtures for unfinished endpoints.

Stage B covered transactional writes, scheduling, integration and security tests.

Stage C covered release validation, Vercel deployment, rollback and device acceptance.

The first priority was sign-in, reporting, photos, verification, routing, repair evidence and tracking. Complaints, escalations and administration followed.
