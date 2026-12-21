# CivicShield contributor instructions
- Master specification and API contracts are authoritative. Keep Stage A foundation intact; no duplicate matching or new external services.
- Gemini implements UI on a separate branch from the validated Stage A commit. See GEMINI.md for exact ownership. No workflow backend writes during Gemini handoff.
- Use npm and committed lockfile, Node 24, strict TypeScript, Zod contracts, App Router, Tailwind/shadcn, Lucide, React Hook Form, Leaflet. No new dependency without demonstrated need.
- Use server-only DB and auth. Verify actor from signed session and current identity; scope every read/write. Never trust a role/owner from client, expose secret keys, commit .env or real personal data.
- Client requests use /api, same-origin credentials, typed envelope. Render actual errors and mark fixture mode prominently. Do not silently fall back to demo fixtures.
- Use UTC ISO timestamps, immutable audit events, idempotent transaction-based workflow writes in Stage B. No destructive migration without owner approval.
- Before handoff run npm run check, npm run test:e2e and supabase test db where available; report actual outcomes, including unrun checks. Do not merge main without app/database checks and owner approval.
