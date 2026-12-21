# CivicShield v0.1

Academic geospatial hazard-reporting demonstration for mentor review on 23 December 2026. Synthetic data for Durgapur and Bardhaman; no municipal affiliation.

**Stage A only.** Signed demo sessions, database foundation and scoped reads are implemented. Workflow mutations intentionally return 501. No broad UI or duplicate matching has been implemented.

## Start

1. Use Node 24 and npm. Run `npm ci`.
2. Run `npm run dev` for the foundation shell at http://localhost:3000.
3. For data-backed reads, create an isolated Supabase Free project. Apply migrations in order and run `supabase/seed.sql` once on the clean demo DB. Alternatively run `supabase start && supabase db reset` with Docker and Supabase CLI.
4. Copy `.env.example` to `.env.local`. Set URL and server-only secret key (legacy service role also works), two distinct 32+ character random secrets (e.g. `openssl rand -hex 32` each), correct origin and `DEMO_ENABLED=true`. Share the access secret privately with demo participants only.
5. Run `npm run check`, then `npx playwright install chromium && npm run test:e2e`. With a local Supabase stack run `supabase test db`.

## Handoff

Read [GEMINI.md](GEMINI.md) first. See [master specification](docs/MASTER_SPECIFICATION.md), [API contracts](docs/API_CONTRACTS.md), [security](docs/SECURITY.md), [demo runbook](docs/DEMO.md), and [validation](docs/VALIDATION.md). Do not merge or deploy the Stage A branch as a completed demo.
