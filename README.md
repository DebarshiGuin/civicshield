# CivicShield

[![CivicShield CI](https://github.com/DebarshiGuin/civicshield/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/DebarshiGuin/civicshield/actions/workflows/ci.yml)
[![Latest version tag](https://img.shields.io/github/v/tag/DebarshiGuin/civicshield?filter=v*&sort=semver)](https://github.com/DebarshiGuin/civicshield/tags)

[Open the pilot](https://civicshield-pwa.vercel.app/) · [Technical documentation](docs/README.md) · [Changelog](docs/CHANGELOG.md)

A pothole report is only useful if someone can find it, take responsibility and show what changed. CivicShield tracks hazards in **Durgapur and Burdwan, West Bengal**, from the first photograph to independent review of the repair.

**Academic pilot.** The eight departments are simulated. CivicShield has no municipal affiliation and does not dispatch emergency services.

![CivicShield showing two sample hazards on the Durgapur map](docs/assets/map.webp)

*Local Chromium capture with test records. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).*

## How a case moves

Visitors can browse explicitly published hazards without signing in. Verifiers write public summaries and decide whether to show an exact pin, approximate area or no location. Public photos require separate review. Private originals stay in restricted Storage. Map clusters describe loaded results only.

Choose one of 18 categories, confirm the hazard pin and attach evidence. **Take photo** requests the rear camera on supported phones. **Choose image** opens the gallery or file browser. Device and browser settings determine which picker opens. Both paths use the same local preparation and server-side sanitisation.

In the account menu, **My profile** shows verified details and lets citizens edit their display name. **Preferences** saves the city and sign-in appearance. The header appearance control changes this device immediately. Neither screen changes permissions.

```mermaid
flowchart LR
  A[Report] --> B{Verifier}
  B -->|Reject| C[Reason recorded]
  B -->|Approve| D[Route ticket]
  D --> E[Department repair]
  E --> F{Proof review}
  F -->|Return| E
  F -->|Accept| G[Closed]
  G -->|Approved reopening| E
```

| Role | Responsibility |
| --- | --- |
| Citizen | Confirm a hazard pin, attach evidence, track personal cases and request a review or reopening |
| Verifier | Decide reports, publication, repair proof and reopening requests |
| Department staff | Acknowledge assigned work, record progress and submit repair evidence |
| Supervisor | Inspect complaints and escalations, transfer eligible overdue work |
| Administrator | Assign unrouted tickets and maintain departments, routing and deadlines |

PostGIS checks the submitted pin against approved municipal boundaries and derives the ward. The pilot covers 43 Durgapur wards and 35 Burdwan wards. Ambiguous wards and missing matches require manual assignment. The stable Burdwan identifier is `bardhaman`. The scheduler checks deadlines every five minutes.

## Architecture

| Layer | Components |
| --- | --- |
| Interface | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS, Lucide, Leaflet |
| Requests | Same-origin Node.js 24 handlers, React Hook Form, Zod |
| Identity and evidence | Google via Supabase Auth, private Supabase Storage, time-limited image links |
| Persistence | PostgreSQL transactions, PostGIS, pg_cron |
| Delivery | GitHub Actions, Vercel Git integration |

The browser calls the application server. Each protected operation checks identity and scope before database access. Transactional functions enforce state changes and record events. See [architecture](docs/ARCHITECTURE.md), [schema](docs/DATABASE.md), [API contracts](docs/API_CONTRACTS.md) and [security](docs/SECURITY.md).

## Run locally

Use Node 24, npm, Docker and Supabase CLI 2.75.0 for a disposable development stack.

```sh
npm ci
supabase start
cp .env.example .env.local
```

Set `APP_ORIGIN=http://localhost:3000`, local `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and an independent 32-byte random hex `PUBLIC_API_SECRET`. Keep these values server-side. Run `npm run dev` and open [localhost](http://localhost:3000). New installations start with reporting disabled. Follow [local setup](docs/DEVELOPMENT.md) and the [operator guide](docs/V02_BACKEND.md) for OAuth, boundary approval and authority identities.

Stop the development server before testing.

```sh
npm run check
npx playwright install --with-deps --only-shell chromium
npm run test:e2e
```

The [test guide](docs/TESTING.md) covers migrations, pgTAP, real HTTP and the five-role browser workflow on isolated data. Simulated Google records cannot validate live Google consent. Both CI jobs run on pull requests to main and on main pushes. Vercel deploys main automatically. Database changes require separate review. See [deployment and recovery](docs/DEPLOYMENT.md).

## Install and reconnect

Open the HTTPS site, then use **Install** when offered or the browser’s installation menu. On iPhone or iPad use Safari’s Share menu and **Add to Home Screen** where supported. Choose Appearance in the header or mobile menu.

Maps, evidence and submissions require connectivity. After initial setup the worker can show a retry page for the home URL. It stores no case data or tiles. Keep an interrupted form open, check for a receipt and reconnect before retrying. Closing a page can lose an unfinished draft. Matching retries in the same tab can reuse a pending request ID for up to an hour. See [retry limits](docs/SECURITY.md).

## Scope and credits

Hosted processing requires separately authorized operators. Device testing and live multi-role acceptance are [manual checks](docs/DEMO.md). Future work includes evaluating duplicate detection and notifications after pilot validation.

Final-year project by [Debarshi Guin](https://github.com/DebarshiGuin). AI tools assisted implementation and review. [Historical records](docs/archive/README.md) preserve early development context.
