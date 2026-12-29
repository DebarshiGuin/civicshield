# Architecture

CivicShield uses a single full-stack Next.js application. The browser calls same-origin route handlers that validate requests and enforce permissions. Database functions apply workflow changes in transactions. PostgreSQL checks deadlines every five minutes. A separate daily Vercel job handles [abandoned uploads](V02_BACKEND.md#abandoned-uploads).

```mermaid
flowchart TD
  UI[React pages and forms] -->|HTTPS /api| API[Next.js route handlers on Vercel]
  API --> AUTH[Supabase Auth and Zod validation]
  API --> MAP[Rate-limited public map projection]
  MAP --> DB
  AUTH --> DAL[Server-only data access]
  DAL -->|Scoped reads and transactional RPCs| DB[(Supabase PostgreSQL + PostGIS)]
  DAL -->|Private uploads and signed links| STORE[Supabase Storage]
  CRON[pg_cron] -->|Check deadlines every five minutes| DB
  CLEAN[Vercel Cron] -->|Daily media cleanup| API
  UI -->|Map tiles only| OSM[OpenStreetMap]
  GH[GitHub repository] --> CI[GitHub Actions tests]
  GH -->|Reviewed main commits| VERCEL[Vercel Git deployment]
  VERCEL --> API
```

## Application layers

| Layer | Implementation | Responsibility |
| --- | --- | --- |
| Presentation | [`src/app/`](../src/app/), [`src/components/`](../src/components/) | Public map, Google sign-in, five role dashboards, forms and timelines |
| Client integration | [`src/lib/ui/`](../src/lib/ui/), [`src/lib/contracts/`](../src/lib/contracts/) | Typed API calls, session/workspace state, request IDs and display formatting |
| API and contracts | [`src/app/api/`](../src/app/api/), [`src/lib/contracts/`](../src/lib/contracts/) | HTTP endpoints, shared schema validation and documented workflow transitions |
| Server | [`src/lib/server/`](../src/lib/server/) | Configuration, sessions, origin checks, private media and database calls |
| Persistence | [`supabase/migrations/`](../supabase/migrations/) | Tables, constraints, PostGIS geography, service-only RPCs and Cron |
| Automated test data | [`tests/integration/test-seed.sql`](../tests/integration/test-seed.sql), [`tests/integration/test-auth.mjs`](../tests/integration/test-auth.mjs) | Disposable local Supabase only |
| Validation and operations | [`tests/`](../tests/), [`supabase/tests/`](../supabase/tests/), [`scripts/`](../scripts/), [`.github/`](../.github/) | Unit, browser, integration and database tests, deployment checks and CI |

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
- **PostGIS:** Polygon coverage determines the city and ward. A GiST index supports queries on the approved publication point.
- **Private object storage:** photographs are separated from relational metadata and delivered through short-lived authorized links.
- **Database scheduler:** escalation does not depend on an active browser session. It records persistent runs and deduplicates effects.
- **Public access** uses the rate-limited map projection. Private routes recheck Auth claims and current database scope. Every write requires the configured Origin.

## Delivery

GitHub Actions validates the application and an isolated database; Vercel's native Git integration deploys reviewed commits on `main`. Preview/development environments do not receive the production database credentials. Schema changes are a separate reviewed operation, never a side effect of a Vercel application build.

See [development](DEVELOPMENT.md), [deployment](DEPLOYMENT.md), [database](DATABASE.md) and [security](SECURITY.md).

## Design system

Use semantic surface, foreground and border tokens from `src/app/globals.css`. Space controls in 4 px increments, with 12–16 px field gaps and 20–24 px section gaps. Standard targets are 44 px and compact controls 40 px. Keep status text alongside color. Preserve the custom label size in the Tailwind merge configuration.

The pre-paint script and ThemeProvider share the same preference. Desktop Appearance and the mobile navigation drawer use native radio inputs. The map renders approved points and groups loaded records in 32 px projected cells at the current zoom. The list retains individual records. The server remains authoritative for coverage, publication, roles and workflow stages.

Keep primary actions near their scope. Use compact rows for queues, text labels for deadlines and native dialogs for mobile navigation and enlarged evidence. The map uses Leaflet and attributed OpenStreetMap tiles with a muted low-luminance treatment in dark mode. Keep map symbols and attribution outside the tile filter. Coordinate lookup stays on device. An external autocomplete service would need separate privacy and [usage policy](https://operations.osmfoundation.org/policies/nominatim/) review.

Account defaults apply at Google sign-in. Per-device appearance and per-tab city, filters, zoom per city and coarse map region are convenience settings. The browser never saves the GPS fix as a preference. Drafts stay in memory. The production worker handles network failure for a bare home navigation and leaves other requests alone. It writes no caches and does not force a running page to update.

Profile and Preferences share the [authenticated profile endpoint](API_CONTRACTS.md). A profile save sends the display name alone. Preferences send city and appearance together. The database updates only the submitted section, while older clients can still send the full payload.

The hazard and repair forms share a native rear-camera hint and a separate unrestricted file-picker source for supported image formats. Both feed the same bounded image preparation, review and private upload path.

### Interaction timing

Use the shared motion tokens in `src/app/globals.css`. Controls respond in 120 ms, menus in 170 ms and navigation drawers in 220 ms. Map movements are short and interruptible. Keep animations off security decisions, remove withdrawn content immediately and honor reduced motion in both CSS and Leaflet. Always expose progress and completion in text.
