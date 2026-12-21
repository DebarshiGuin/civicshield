# Stage A validation — 2026-12-21

Executed locally on Node 24.24.0 / npm 11.21.3 using locked dependencies.

| Check | Actual result |
|---|---|
| npm run lint | Passed, zero warnings |
| npm run typecheck | Passed |
| npm test | 6 Vitest tests passed (schema, roles, token, fixture) |
| npm run build | Passed, optimized Next production build |
| npm audit; npm audit --omit=dev | 0 reported vulnerabilities each |
| Playwright HTTP tests | 2 passed (shell/health HTTP, demo disabled fails closed) |
| Playwright browser render | Blocked: default system Chromium missing executable; official download HTTP 403; Debian Chromium extracted and launched but environment denied Unix socket creation (EPERM). Browser test remains enabled in CI. |
| PostgreSQL migration and seed | Passed with PostgreSQL 17.12, PostGIS and pg_cron installed in temporary local database; minimal Supabase storage.buckets/roles harness, not a live Supabase instance |
| pgTAP foundation tests | 10/10 passed in same local harness after correcting has_table overload |
| Full Supabase CLI stack / hosted login, Storage, PostgREST | Not run: Docker unavailable, no Supabase project/credentials |
| Cron scheduled/manual workflow, full workflow E2E | Reserved for Stage B/C |
| GitHub Actions and Vercel deployment | CI configured; actual run/deployment must be verified remotely |

No live municipal data, field validation or production deployment. Initial lint warning fixed, Next server smoke configured with explicit localhost after environment network-interface enumeration error. Full CI app + database gate remains required before merging.
