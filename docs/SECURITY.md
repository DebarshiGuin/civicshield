# Security
Demo enabled only by DEMO_ENABLED=true and required server env. All handles including citizens require shared randomly generated access secret. Identity looked up on server, JWT-like HMAC token signs subject + iat/exp only (2h); role/department refreshed from active DB identity each request. Cookie HttpOnly, SameSite Strict, Secure for HTTPS, path /. Logout clears cookie; individual revocation via identity active=false; rotate signing secret to revoke all sessions. Exact Origin enforced on mutations including login/logout; no cross-origin API. No public privileged entry. Shared secret grants access to all demo handles; distribute only to trusted participants. Use isolated synthetic data and disable demo after review. Handlers bound JSON and multipart reads. The database rate limiter allows 12 attempts per known handle per minute, a shared 12 for unknown handles and 90 total including successful sign-ins. It fails closed if unavailable. Shared quotas can temporarily block legitimate participants. Review session rotation, edge throttling and CSP before deployment.

| Actor | Read scope | Write scope (Stage B) |
|---|---|---|
| Citizen | own reports, related tickets, own timeline/media | own report upload/create, complaint, reopen |
| Verifier | reports, all tickets, relevant evidence | report/proof/reopen review; reason mandatory |
| Staff | tickets in own department, related evidence | acknowledge/start/update, upload proof/submit |
| Supervisor | escalated or complaint-linked tickets | transfer escalated active work only |
| Admin | all tickets, configuration | initial assignment of unassigned tickets, config, protected scheduler |

Catalog department/deadline reference data visible to signed-in actors; routing rules admin only. No direct anonymous or authenticated DB table grants. Service role bypasses RLS, so enforce department and citizen ownership in every DAL query and RPC. Never accept actor/role from body. For unauthorized specific entity respond 404 to avoid existence leaks. Never expose raw storage path to user; secure media GET validates linkage and returns short-lived signed URL (60s), no public listing. IDs are identifiers, no authorization. No secrets in logs or NEXT_PUBLIC variables. All API responses no-store.

Migration to real auth: introduce Supabase Auth user FK mapping, refactor authorization to subject from verified session, scoped RLS policies at row and storage level, least privilege RPC grants, remove demo secret/handles and seed, migrate audit associations before enabling real data. Do not use demo for operational incidents.

## Hosted demo boundary

Keep credentials confined to Vercel Production. Enable Vercel system environment variables so the runtime can reject preview and development environments even if a demo variable is copied accidentally. Credentials must still be absent at preview build time because branch code can change. Only use reviewed production commits. Require a dedicated Supabase secret key and canonical HTTPS origins on Vercel. Do not reuse a server credential as the shared login secret.

The response policy blocks framing, embedded objects, cross-origin forms and foreign base URLs. It permits same-origin geolocation and leaves scripts, map tiles and signed images compatible with the existing UI. It does not enforce script nonces. Avoid real coordinates and image metadata. Follow [deployment and shutdown](STAGE_C.md) to check effective grants and rotate keys across deployments.
