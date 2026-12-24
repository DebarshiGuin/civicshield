# Architecture

CivicShield uses a single full-stack Next.js application. The browser calls same-origin route handlers; those handlers validate requests and enforce permissions before using a server-side database client. Database functions own transactional workflow changes. The scheduler runs in PostgreSQL rather than in a browser or Vercel function.

```mermaid
flowchart TD
  UI[Browser: React pages and forms] -->|HTTPS /api| API[Next.js route handlers on Vercel]
  API --> AUTH[Supabase Auth and Zod validation]
  API --> MAP[Rate-limited public map projection]
  MAP --> DB
  AUTH --> DAL[Server-only data access]
  DAL -->|Scoped reads and transactional RPCs| DB[(Supabase PostgreSQL + PostGIS)]
  DAL -->|Private uploads and signed links| STORE[Supabase Storage]
  CRON[pg_cron every five minutes] --> DB
  UI -->|Map tiles only| OSM[OpenStreetMap]
  GH[GitHub repository] --> CI[GitHub Actions tests]
  GH -->|Reviewed main commits| VERCEL[Vercel Git deployment]
  VERCEL --> API
```

## Application layers

| Layer | Implementation | Responsibility |
| --- | --- | --- |
| Presentation | `src/app/`, `src/components/` | Landing, login, five role dashboards, forms and timelines |
| Client integration | `src/lib/ui/`, `src/lib/contracts/client.ts` | Typed API calls, session/workspace state, request IDs and display formatting |
| API and contracts | `src/app/api/`, `src/lib/contracts/` | HTTP endpoints, shared schema validation and documented workflow transitions |
| Server | `src/lib/server/` | Server configuration, session and origin checks, scoped reads, private media and RPC invocation |
| Persistence | `supabase/migrations/` | Tables, constraints, PostGIS geography, service-only RPCs and Cron |
| Automated test data | `scripts/test-seed.sql`, `scripts/test-auth.mjs` | Disposable local Supabase only |
| Validation and operations | `tests/`, `supabase/tests/`, `scripts/`, `.github/` | Unit, browser, integration and database tests, deployment checks and CI |

## A report request, end to end

1. The citizen enters a description, category, city and coordinates and selects a photo. The form validates input with Zod and React Hook Form.
2. The browser uploads the file to `POST /api/media`. The server checks the session, role, file bounds, MIME signature and purpose before private storage registration.
3. The report form sends `POST /api/reports` with the returned media ID and a UUID request ID. The database verifies coverage and ownership, derives the ward and creates the report atomically.
4. A verifier reviews that pending report. Approval locks the record, creates the hazard/ticket, selects the active routing rule and records the initial audit events in one transaction.
5. Department and verifier actions use the same server/database boundary for subsequent state changes. A signed media link is issued only after checking access to the associated record.

The browser never receives the Supabase service credential. UI control visibility is not an authorization boundary. The server reloads the active identity from the signed session and the database enforces workflow invariants. Identical request-ID retries return the prior result; changed payloads conflict.

## Design choices

- **Next.js and React:** shared application and API in one TypeScript repository, without operating a separate backend host.
- **PostgreSQL:** relational integrity, foreign keys, transactions, row locks and unique constraints suit workflow and audit records.
- **PostGIS:** WGS84 geography and GiST indexing provide a foundation for future spatial queries. Routing presently uses exact city/ward/category rules, not proximity matching.
- **Private object storage:** photographs are separated from relational metadata and delivered through short-lived authorized links.
- **Database scheduler:** escalation does not depend on an active browser session. It records persistent runs and deduplicates effects.
- **Explicit preview:** `?preview=1` shows a labelled synthetic UI, not the real database. A real API failure is never replaced by synthetic success.

## Delivery

GitHub Actions validates the application and an isolated database; Vercel's native Git integration deploys reviewed commits on `main`. Preview/development environments do not receive the production database credentials. Schema changes are a separate reviewed operation, never a side effect of a Vercel application build.

See [development](DEVELOPMENT.md), [deployment](DEPLOYMENT.md), [database](DATABASE.md) and [security](SECURITY.md).
