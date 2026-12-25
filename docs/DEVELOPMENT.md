# Local development

Use Node 24 and the repository lockfile. Use Docker and Supabase CLI 2.75.0 for disposable integration tests. Never connect the test harness to hosted infrastructure.

1. Run `npm ci`. Start a new local project with `supabase start`. The eight ordered migrations create the schema and private bucket. Automatic seeding is disabled.
2. Copy `.env.example` to `.env.local`. Set `APP_ORIGIN=http://localhost:3000`. Supply the local API URL in `SUPABASE_URL` and the matching local publishable/anon and secret/service keys in `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`. Generate a separate 32-byte random hex string for `PUBLIC_API_SECRET`. Keep all values server-side and out of logs.
3. Run `npm run dev`. The map should load with no published hazards. An unconfigured server returns an error. Reporting requires a reviewed polygon.
4. For interactive sign-in configure an isolated development Auth project following [Google setup](V02_BACKEND.md). Use localhost as the app origin and that project's Auth callback. Keep test sessions and fixtures on the disposable local stack only.

See [testing](TESTING.md) for repeatable browser, database and HTTP verification without Google credentials.
