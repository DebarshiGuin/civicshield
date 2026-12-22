# Local development and integration testing

Use a dedicated synthetic project. Apply all migrations before starting the new server. Seed only a clean demo database. A fresh local database needs all four ordered migrations. An existing database needs only migrations missing from its ledger. Do not reset a hosted project. The five-minute scheduler starts with the management migration and can process the historical seeded ticket before the first manual run.

## Local application setup

Prerequisites: Node.js 24, npm, Docker, Supabase CLI (the CI workflow pins 2.75.0), and Git. Start from a reviewed checkout of the repository.

```sh
npm ci
supabase start
supabase status
```

The first start initializes the disposable local database from the migration and seed files. For a previously used local stack, confirm the migration history and use a local-only reset only if its data can be discarded.

Copy `.env.example` to `.env.local` in the project root. Use the local API URL and local service-side key printed by the Supabase CLI, **not** a publishable/anon key. Set `APP_ORIGIN=http://localhost:3000`, `DEMO_ENABLED=true`, and generate two distinct random 32-byte secrets for `SESSION_SECRET` and `DEMO_ACCESS_SECRET`. The demo access secret is the private login password. Never commit the file or paste secrets in a test report.

```sh
npm run dev
```

Open http://localhost:3000. Sign in with one of the seeded demo handles from [the demonstration guide](MENTOR_DEMO.md). To inspect the UI without a configured database, leave the demo disabled and use the explicitly labelled preview pages. Preview records are not persistent.

## Integration verification

Use Node 24, Docker, Supabase CLI and the committed npm lockfile. For local integration tests use a fresh, disposable local stack. The reset and HTTP suite change its data.

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:e2e
supabase start
supabase db reset --local
supabase test db
node tests/integration/backend.mjs
```

The browser suite uses a disabled demo server plus explicit previews and intercepted API responses. The integration script runs a separate production server on loopback port 3122, obtains credentials from the local CLI, and creates fresh temporary session and access secrets. It requires the configured loopback Supabase URL on port 54321 and fresh seed records. It exercises real Storage, PostgREST, login throttling and session cookies. It also uses Docker to schedule a short-lived copy of the installed Cron command on the local database and verifies a completed run before removing that test schedule. Never point the suite at shared data.

## Workflow boundaries

- The server derives the subject from a signed cookie. Service-only database functions reload and lock the active identity. They check role, current department, ownership and workflow state. The final response is parsed through the existing Zod output contract.
- UUID-bearing operations lock the subject and request key, hash the validated payload together with its operation and target, and save the original response in the same transaction as the audit event. Duplicate submissions with different content return 409. A lost response can be retried unchanged. Configuration uses its existing unique keys and optional record IDs. Uploads get new IDs on each attempt.
- Multipart requests allow 64 KiB overhead around a 3 MiB JPEG, PNG or WebP. The server checks magic bytes and container markers against the declared MIME type. It reserves a generated object name before writing to private Storage. Registration and review check bucket privacy, object presence, size, MIME, purpose and linkage. Unlinked objects cannot be downloaded. An issued link is a bearer capability for 60 seconds. Do not log it.
- Failed uploads are retired under a row lock. On subsequent uploads by that identity, up to ten failed or unlinked uploads older than 24 hours are reclaimed via Storage. A failed cleanup is retried on a later upload. An inactive uploader can therefore leave unused objects until maintenance. There is no background deletion of linked evidence. These checks do not decode images, remove metadata or scan for malware. Use synthetic images only.
- Approval routes by city, trimmed ward and category. Missing routes or inactive destinations yield unassigned work. An administrator makes the initial assignment. A supervisor may transfer escalated active work to another active department. A transfer starts a new cycle requiring acknowledgement. A complaint grants supervisor visibility only. Pending proof and closed work cannot be transferred.
- Only verifier proof acceptance closes a ticket. A rejected proof goes back to work. Reopening requires a pending request, explicit reviewer decision and an active assigned department. Approval starts a fresh acknowledged cycle in progress. If that department is disabled, an administrator must reactivate it first.
- Both manual and automatic runs persist in scheduler_runs. Each cycle can produce at most one escalation per deadline. Late acknowledgements and closures count. Cycle changes retain historical deadlines. A historical miss never flags the new cycle. Repeated sweeps create separate run receipts even when no deadlines are newly missed.

## Before any hosted demonstration

Review private bucket configuration and the scheduled job in the target project, verify a completed automatic run, then confirm signed-in writes and media access on the intended origin. Test GPS fallback and image capture on a physical device. Keep preview credentials isolated, disable the demo when unused and rotate the shared secrets. Historical implementation and validation notes are preserved in the [archive](archive/README.md).

## Full CI sequence

For the full verification sequence see [CI](../.github/workflows/ci.yml) and [hosted setup](DEPLOYMENT.md). The database job starts the disposable CLI stack, resets **local only** without seed, verifies the deployment SQL and runs the guarded seed twice. It waits for the actual five-minute schedule and its two seed misses before the HTTP suite performs manual actions. After that suite, `node tests/integration/browser.mjs` exercises the built server on loopback port 3123 with Chromium and restarts the app to check persistence. Only third-party map tile traffic is blocked by the test. These scripts change synthetic records and have no hosted mode.
