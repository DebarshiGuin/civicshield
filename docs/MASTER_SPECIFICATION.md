# Master specification

Scope follows the CivicShield master prompt over the proposal. Mentor demo by 22 Dec, review 23 Dec 2026. Study cities Durgapur and Bardhaman; sample wards and departments are synthetic. Academic demo only.

## Vertical slice
1. Citizen signs in with configured access secret and predefined handle; submits required photo, category, city, ward, description, GPS accuracy or manual pin. Report UUID is reference. Own reports and tickets only.
2. Verifier approves/rejects with reason. Atomic approval creates one hazard and ticket per original report; configurable exact city/ward/category routing; missing/inactive route means unassigned. Preserve reports. Later matching explicitly excluded.
3. Department staff only sees its assigned tickets. Acknowledge then start and update work. Assignment snapshots deadline rule; medium 24h acknowledgement and 168h resolution from assignment. UTC.
4. Cron checks missed ack/resolution deadlines and records one escalation per ticket cycle and deadline. Manual demo run shares same logic and is visibly differentiated. Complaints independent of escalation. Supervisor sees escalations.
5. Staff uploads valid after-photo and work description; independent verifier reviews proof. Only acceptance closes. Rejection returns to in progress. Citizen sees audit timeline and can request reopening; verifier reviews request.
6. Admin manages departments, routing and deadline configuration. No external notifications, no real municipal claims, no OAuth/email/SMS, no ML or duplicate matching.

## Scope by phase
A: foundation schema/seed, authentication, read APIs, shared contracts, explicit unavailable mutation routes, fixture and UI guidance, CI config, docs.
Gemini: UI only, explicit fixture mode for unfinished endpoints. B: transactional writes, scheduler, complete integration/security tests. C: release validation, Vercel native deployment, rollback and real device acceptance. P0 login/report/photo/verification/routing/work/proof/tracking; P1 complaints/escalations/admin.
