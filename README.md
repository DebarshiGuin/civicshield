# CivicShield

CivicShield is a final-year project for reporting and tracking public infrastructure hazards, such as potholes, exposed wiring and damaged drains. It connects citizen submissions to an accountable repair workflow: a verifier reviews the report, the responsible department carries out the repair, and an independent verifier checks the repair evidence before closure.

[Live academic demo](https://civicshield-pwa.vercel.app/) · [Project documentation](docs/README.md) · [Source and test history](docs/CHANGELOG.md)

## Features

- Citizen hazard reports with a photograph, category, description and GPS or manually selected location.
- Independent report verification and rule-based assignment to departments.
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
| Data and evidence | Supabase PostgreSQL, PostGIS, private Supabase Storage |
| Scheduled tasks | PostgreSQL pg_cron |
| Testing and delivery | Vitest, Playwright, pgTAP, GitHub Actions, Vercel |

## Run locally

Install Node.js 24, npm, Docker and the Supabase CLI. A local Supabase stack is required for persistent workflows.

```sh
npm ci
supabase start
```

Copy `.env.example` to `.env.local` and configure the local database URL, service-side key and separate random session and demo access secrets. Follow the [development guide](docs/DEVELOPMENT.md) for database initialization and environment variables. Then run:

```sh
npm run dev
```

Open http://localhost:3000. The app also supports explicitly labelled synthetic previews without database persistence.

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
| [Demonstration](docs/MENTOR_DEMO.md) and [Viva guide](docs/VIVA_GUIDE.md) | Walkthrough and technical explanations |

## Project status

Version 0.1.0 is a deployed academic prototype using synthetic records for Durgapur and Bardhaman. It does not contact municipal authorities, use production identity verification or implement multimodal duplicate detection. The live demonstration uses predefined accounts and a private shared access secret; it is not a public reporting service.

AI-assisted development and review were used. Historical development notes are retained separately in the [archive](docs/archive/README.md).
