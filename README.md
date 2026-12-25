# CivicShield v0.2.1

CivicShield is a final-year project for reporting and tracking public infrastructure hazards, such as potholes, exposed wiring and damaged drains. It connects citizen submissions to an accountable repair workflow: a verifier reviews the report, the responsible department carries out the repair, and an independent verifier checks the repair evidence before closure.

[Setup and release gates](docs/V02_BACKEND.md) · [Documentation](docs/README.md) · [Changelog](docs/CHANGELOG.md)

## Features

- Browse approved public hazards in Durgapur and Burdwan without signing in. Move the map or choose a city, filter by status or category and load more results.
- Choose System, Light or Dark. Theme overrides persist across visits. The selected city follows the report sign-in flow in the same browser tab when session storage is available.
- Sign in through Google to use protected workspaces. The project owner provisions authority roles. Public markers require explicit verifier approval and use generalized locations.
- Select the hazard with a map click, coordinates or GPS. Both report and repair forms prepare large JPEG, PNG and WebP photos for the 3 MiB upload limit.
- Independent report, proof and reopening queues. Unrouted tickets show the original evidence before manual assignment.
- Department work queues, status updates and repair evidence.
- Configurable service-level deadlines, automatic escalation and supervisor oversight.
- Citizen complaints, reopening requests and an auditable ticket history.
- Administrative controls for departments, routing and deadline configuration.

## Technology

| Area | Technology |
| --- | --- |
| Web interface | React 19, Next.js 16 App Router, TypeScript, Tailwind CSS 4 |
| Forms and maps | React Hook Form, Zod, Leaflet, OpenStreetMap tiles |
| Backend | Next.js route handlers on Node.js 24 |
| Data and evidence | Supabase Auth, PostgreSQL, PostGIS, private Supabase Storage |
| Scheduled tasks | PostgreSQL pg_cron |
| Testing and delivery | Vitest, Playwright, pgTAP, GitHub Actions, Vercel |

## Run locally

Install Node.js 24, npm, Docker and the Supabase CLI. A local Supabase stack is required for persistent workflows.

```sh
npm ci
supabase start
```

Copy `.env.example` to `.env.local` and supply server variables following [local setup](docs/DEVELOPMENT.md). Run `npm run dev` and open http://localhost:3000. Both cities start with reporting disabled. Burdwan uses the stable API identifier `bardhaman`. A disabled city also hides its public markers. The owner must approve the geographic coverage. The [operator guide](docs/V02_BACKEND.md) covers Google OAuth, migrations and role provisioning.

Run `npm run check` to lint, type-check, unit-test and build. Additional browser, database and integration checks are documented in [Testing](docs/TESTING.md).

## Documentation

| Document | Contents |
| --- | --- |
| [Project overview](docs/PROJECT.md) | Problem, objectives, roles, workflow, scope and limitations |
| [Architecture](docs/ARCHITECTURE.md) | Application layers, data flow and repository structure |
| [Database](docs/DATABASE.md) | Schema, relationships, routing, transactions and scheduler |
| [API reference](docs/API_CONTRACTS.md) | Endpoints, payloads, roles and response conventions |
| [Development](docs/DEVELOPMENT.md) and [Deployment](docs/DEPLOYMENT.md) | Local setup, hosted environment, migrations and rollback |
| [Security](docs/SECURITY.md) and [Testing](docs/TESTING.md) | Access control, validation and test evidence |
| [Demonstration](docs/MENTOR_DEMO.md) | Role-by-role workflow and rehearsal checklist |

## Project status

[Open CivicShield](https://civicshield-pwa.vercel.app/) · [Pilot operations](docs/DEPLOYMENT.md)

This academic pilot has no municipal affiliation or emergency dispatch. Reporting availability comes from approved PostGIS service areas. The pilot uses 43 Durgapur and 35 Burdwan wards with four category rules per ward. Its eight departments are simulated. Other categories and ambiguous ward matches require manual assignment. Tests use disposable local Auth sessions and simulated Google provider records.

AI-assisted development and review were used. Historical development notes are retained separately in the [archive](docs/archive/README.md).
