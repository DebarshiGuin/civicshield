# Local development

[Documentation](README.md) · [Test guide](TESTING.md) · [Operator guide](V02_BACKEND.md)

Use Node.js 24, npm, Docker and Supabase CLI 2.75.0 to match the [CI workflow](../.github/workflows/ci.yml). Run commands at the repository root. Keep development and tests on a disposable stack with its own credentials.

## Start the local stack

```sh
npm ci
supabase start
cp .env.example .env.local
```

On Windows PowerShell, use `Copy-Item .env.example .env.local` for the last step. Skip the copy if you already have a local configuration.

Supabase applies the [ordered migrations](../supabase/migrations/) to a fresh database and creates the private evidence bucket. Automatic seeding is disabled. Keep the URL and keys printed by `supabase start` private.

## Configure the server

Fill in `.env.local` using the local project’s output. Keep these variables server-side.

| Variable | Local value |
| --- | --- |
| `APP_ORIGIN` | `http://localhost:3000` |
| `SUPABASE_URL` | Local API URL |
| `SUPABASE_PUBLISHABLE_KEY` | Local publishable or anon key |
| `SUPABASE_SECRET_KEY` | Local secret or service role key |
| `PUBLIC_API_SECRET` | Independent 32-byte random value encoded as 64 hexadecimal characters |

Generate the last value locally and keep it out of logs and version control.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Leave `CRON_SECRET` empty for ordinary local work. The [scheduled media cleanup](V02_BACKEND.md#abandoned-uploads) uses a separate production secret.

## Start the app

Run `npm run dev` and open [localhost:3000](http://localhost:3000). An empty map is expected on a fresh stack. A configuration error needs investigation even when the map tiles load.

- **Sign-in** requires a separate development OAuth configuration. Follow the [Google setup](V02_BACKEND.md#configure-google-and-supabase) with the local origin and the development project’s callback.
- **Reporting** requires an enabled service area with reviewed geometry. See [coverage and routing](V02_BACKEND.md#coverage-routing-and-quotas).
- **Automated tests** use isolated identities and fixtures. Stop the development server before following the [test guide](TESTING.md). Never point the harness at a hosted database.
