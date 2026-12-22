# Tasks and ownership
Stage A lead: schema, seed, private storage, demo auth, scoped reads, contracts, stubs, fixture, CI, docs, check evidence. Gemini G1–G7 in GEMINI.md.

## Stage B scope (see STAGE_B.md for validation)
- P0: media upload/download with actual existence, ownership, MIME signature, limits and orphan cleanup. Report creation + approval atomic, idempotent routing (fallback unassigned).
- P0: assignment, ack/start/update, proof submission + independent verification and closure; transitions locked and auditable. Ticket detail read scope. Receipt retry and race tests.
- P1: citizen complaints/reopen, verifier reopening, supervisor escalation, admin upserts, scheduled and manual escalation with source and run record. Define supervisor access on escalation/complaint; no department crossover.
- Security integration negative tests incl unauthorized/CSRF/storage/invalid transition/missing proof/concurrent verification/repeated scheduler. Add credential rate limiting.
- Replace all critical-path mock states with DB; do not pretend fixtures persisted.

## Stage C reserved for lead
Full E2E/mobile/GPS fallback, real data persistence and actual Cron execution; deploy via Vercel native Git integration. Validate migrations, health/readiness, production and preview isolation, rollback and harmless redeploy with credentials. Device and mentor acceptance by owner.
