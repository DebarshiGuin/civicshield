# Demo runbook
## Signed-in rehearsal
Run local app and check /api/health; with isolated seeded Supabase and configured env, POST /api/session with exact same origin, handles citizen, citizen2, verifier, roads, drainage, supervisor, admin and private shared secret. GET /api/me, reports, tickets, catalog. Confirm citizens and departments differ in scope. Use the signed-in screens for persistence and keep preview mode separate. Never reveal secret in recording.

## Workflow rehearsal
1. Citizen login; photo of synthetic hazard, GPS or manual pin, demo-1, pothole, description; save reference. Reload.
2. Verifier review/approve; route to Demo Roads, or other ward manual admin assign. Reject a separate report with reason.
3. Roads staff acknowledge, start, update; drainage cannot see it.
4. Show seeded overdue ticket 50000000-0000-4000-8000-000000000001; admin manual scheduler trigger with source manual, rerun no duplicate. Supervisor sees escalation and complaint; separately verify actual Cron job run records.
5. Staff uploads after photo and describes repair; verifier rejects once then accepts; citizen sees closed timeline and requests reopen. Distinguish any missed deadline from work status.
6. Mentor Q&A on future matching, synthetic data, free-tier limits, security.

## Deployment (Stage C)
Owner creates personal Supabase project and Vercel Hobby account eligible for personal noncommercial use. Link GitHub personal repo, Vercel production branch main. Configure production env per .env.example and isolated preview project or disable demo previews. Migrate clean demo DB then seed, check CI app/database, review and merge. If branch protection not available, owner verifies checks and approves merge manually. Vercel auto deploys from main, no Actions deploy. Verify health and authenticated scoped read after deployment; later test full workflow and harmless redeploy. Roll back Vercel to previous good compatible deployment; prefer forward DB fixes and backup/export demo data before migrations. No destructive changes without approval. Wake Supabase before mentor meeting, keep a local run fallback. Disable demo and rotate secrets after review.
