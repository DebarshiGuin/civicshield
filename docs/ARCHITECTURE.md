# Architecture
```mermaid
flowchart TD
  UI[Next React UI] --> API[Next route handlers]
  API --> Auth[Session and authorization]
  Auth --> DAL[Server data access]
  DAL --> DB[(Supabase PostgreSQL)]
  DAL --> S[Private Storage]
  Cron[Supabase Cron] --> DB
```
One npm app, Node runtime, Vercel Hobby native Git integration. PostgreSQL/PostGIS, Storage and Cron in one Supabase project. No separate server. Client never sees database credentials or signs roles. Route handlers validate input and guard session/origin. DAL is the only data access boundary. Stage B should add RPCs for atomic writes with row locking and receipt keys. UTC timestamps and UUID IDs; no local timezone stored.

## Layout
- src/app: App Router, route handlers in api; foundation shell.
- src/components/ui: shadcn components (config present; add only needed components).
- src/lib/contracts: Zod + inferred types, client API wrapper, permission and transition tables.
- src/lib/server: private config, session signing, current actor lookup and scoped reads.
- src/fixtures: explicit synthetic fixture module for UI development.
- supabase: ordered migrations, seed, pgTAP tests.
- tests: Vitest contracts and Playwright smoke.
- .github: CI/Dependabot; docs: integration and release plan.

## Free plan verification (21 Dec 2026)
- [Supabase pricing](https://supabase.com/pricing): Free has 500 MB DB, 1 GB storage, 5 GB uncached plus 5 GB cached egress, two active projects, pauses after one week inactive. Wake project before rehearsal. Use separate preview/test project or disable demo in previews.
- [Vercel Hobby](https://vercel.com/docs/plans/hobby) is for eligible personal noncommercial projects. No team subscription needed for this personal academic demo. [Git integration](https://vercel.com/docs/git) excludes private organization repositories on Hobby. Current repository is personal/private. [Function limits](https://vercel.com/docs/functions/limitations) default request cap 4.5 MB; use 3 MiB images and multipart overhead under limit. Use local compressed synthetic photos.
- GitHub Actions: Linux, npm cache, concurrency cancellation, 15-min job caps, no deployment token. Check included minutes/spend in account before enabling paid usage. [Billing docs](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Disable paid overages; if private plan lacks enforced branch protection, manual validated merge gate.
- [Next server/client docs](https://nextjs.org/docs/app/getting-started/server-and-client-components), [Supabase keys](https://supabase.com/docs/guides/getting-started/api-keys), [PostGIS](https://supabase.com/docs/guides/database/extensions/postgis), [Cron](https://supabase.com/docs/guides/cron/quickstart).
Hosting/quotas are documented targets, account eligibility and deployments unverified. Vercel project Root Directory repo root, Framework Next.js, Node 24, install npm ci, build npm run build; production branch main. No competing deploy workflow. Preview secrets must target isolated data; otherwise leave demo disabled.
