<p align="center">
  <img src="public/shield-192.png" width="72" height="72" alt="">
</p>

<h1 align="center">CivicShield</h1>

<p align="center">
  Report a street hazard, follow the repair and see who verified the work.<br>
  <strong>Durgapur &amp; Burdwan, West Bengal</strong> · 78 wards · 18 hazard categories
</p>

<p align="center">
  <a href="https://civicshield-pwa.vercel.app/"><strong>Explore the map</strong></a> &nbsp; · &nbsp;
  <a href="docs/README.md">Documentation</a> &nbsp; · &nbsp;
  <a href="docs/DEMO.md#role-walkthrough">Test all five roles</a> &nbsp; · &nbsp;
  <a href="docs/CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <a href="https://github.com/DebarshiGuin/civicshield/actions/workflows/ci.yml"><img src="https://github.com/DebarshiGuin/civicshield/actions/workflows/ci.yml/badge.svg?branch=main" alt="CivicShield CI on main"></a>
  <a href="https://github.com/DebarshiGuin/civicshield/tree/v0.3.2"><img src="https://img.shields.io/badge/pilot-v0.3.2-245AC8" alt="Pilot v0.3.2"></a>
</p>

[![Durgapur public map with a reported pothole and a drain repair in progress](docs/assets/map.webp)](https://civicshield-pwa.vercel.app/)

*Local preview with sample cases. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).*

> **Academic pilot.** CivicShield uses simulated departments. The project has no municipal affiliation and cannot dispatch emergency services.

## From a pothole to a verified repair

Anyone can browse the public map. Sign in with Google to submit a report and follow its private timeline in **My reports**.

1. **Report the hazard.** Choose a category, mark the spot and take a photo or select one from your device. You can place the pin manually if you decline location access.
2. **Review and route.** A verifier checks the report. On approval, CivicShield uses the pin, ward and category to assign a ticket. An administrator handles cases without a matching department.
3. **Track the work.** Department staff acknowledge the ticket, post updates and submit a repair photo. Supervisors see missed deadlines and complaints.
4. **Verify the repair.** A verifier can return the work or accept the evidence and close the ticket. The citizen can request reopening if the problem persists.

[Case lifecycle and deadlines](docs/PROJECT.md#case-lifecycle) · [Five-role walkthrough](docs/DEMO.md#role-walkthrough)

## What appears on the map?

Approving a report creates a ticket. Publishing it is a separate decision.

| Public map | Private case record |
| --- | --- |
| A verifier’s summary and approved case details | The citizen’s original description and submission history |
| An approved exact pin, approximate area or no location | The submitted coordinates used to check service coverage |
| Separately reviewed photos with sensitive areas masked as needed | Original evidence restricted to authorized viewers |

Reporter identities stay off the public map. [How publication and withdrawal work](docs/SECURITY.md)

## What’s left to implement

| Feature | Current behavior in v0.3.2 |
| --- | --- |
| Duplicate detection | Each approved report creates its own case. Matching nearby reports by location, description and photo is future work. |
| Status notifications | Citizens check **My reports** for updates. The app records missed deadlines internally but sends no external alerts. |
| More sign-in options | Google is the only sign-in method. Email and phone sign-in are under consideration. |

### Pilot checks still pending

The five workspaces are implemented. Before handling live cases, provision [authorized accounts](docs/V02_BACKEND.md#first-administrator-and-staff) and complete the [five-role walkthrough](docs/DEMO.md#role-walkthrough) with test data. Verify Google sign-in and report submission end to end, then [check camera capture, GPS and installation on a phone](docs/DEMO.md#physical-phone-acceptance).

## Run locally

Use Node.js 24, npm, Docker and Supabase CLI 2.75.0. From the repository root, start a disposable development environment.

```sh
npm ci
supabase start
cp .env.example .env.local
```

[Configure the local environment](docs/DEVELOPMENT.md#configure-the-server), then run `npm run dev` and open [localhost:3000](http://localhost:3000). A fresh database starts with reporting disabled. The [operator guide](docs/V02_BACKEND.md) covers Google sign-in, city boundaries and authority accounts.

Stop the development server before running `npm run check`. See the [test guide](docs/TESTING.md) for browser, database and integration tests.

## Inside the repository

| Area | Where to start |
| --- | --- |
| Map and workspaces | [Next.js App Router](src/app/) · [React components](src/components/) · [Leaflet map](src/components/public/public-map.tsx) |
| Requests and permissions | [Route handlers](src/app/api/) · [TypeScript and Zod contracts](src/lib/contracts/) · [Server access checks](src/lib/server/) |
| Location and workflow | [PostgreSQL and PostGIS migrations](supabase/migrations/) · [Database model](docs/DATABASE.md) |
| Verification and delivery | [Application tests](tests/) · [Database tests](supabase/tests/) · [GitHub Actions](.github/workflows/ci.yml) · [Vercel deployment](docs/DEPLOYMENT.md) |

[Architecture](docs/ARCHITECTURE.md) · [API reference](docs/API_CONTRACTS.md) · [Install on a phone](docs/PROJECT.md#install-and-reconnect)

---

Final-year project by [Debarshi Guin](https://github.com/DebarshiGuin). [Development history](docs/archive/README.md)
