# Security

Google is the sole production identity provider. The [v0.2 guide](V02_BACKEND.md) covers activation and role provisioning. The server binds the PKCE callback to a short-lived browser nonce, verifies Supabase claims and checks the corresponding Auth session, OAuth method, Google identity, account status and current role in PostgreSQL. Role changes are owner-only and audited. Supabase cookies are HttpOnly, SameSite=Lax and Secure over HTTPS. Session deletion revokes the local Auth session. Mutations require the exact configured Origin. Keep the Auth provider's rate limits enabled.

The public map uses a separate allowlisted projection of explicitly published hazards. Its spatial filter and output both use a 0.005 degree grid. The grid and timestamp can still reveal an approximate area and time. Verifiers should keep sensitive cases private. Images are decoded, oriented and re-encoded without camera metadata. They may still contain identifying visual information. Keep evidence private and avoid personal data.

| Actor | Read scope | Write scope |
|---|---|---|
| Citizen | own reports, related tickets, own timeline/media | own report upload/create, complaint, reopen |
| Verifier | reports, all tickets, relevant evidence | report/proof/reopen review; reason mandatory |
| Staff | tickets in own department, related evidence | acknowledge/start/update, upload proof/submit |
| Supervisor | escalated or complaint-linked tickets | transfer escalated active work only |
| Admin | all tickets, configuration | initial assignment of unassigned tickets, config, protected scheduler |

Catalog department/deadline reference data visible to signed-in actors; routing rules admin only. No direct anonymous or authenticated DB table grants. Service role bypasses RLS, so enforce department and citizen ownership in every DAL query and RPC. Never accept actor/role from body. For unauthorized specific entity respond 404 to avoid existence leaks. Never expose raw storage path to user; secure media GET validates linkage and returns short-lived signed URL (60s), no public listing. IDs are identifiers, no authorization. No secrets in logs or NEXT_PUBLIC variables. All API responses no-store.

Keep server credentials out of preview builds. Use dedicated production keys and Vercel system environment variables. The response policy blocks framing, embedded objects, cross-origin forms and foreign base URLs. It permits same-origin geolocation and does not enforce script nonces. Treat signed evidence URLs as bearer links until their 60-second expiry, including after logout.

## Account removal requests

1. The owner verifies the requester and the Auth UUID privately. Record a case reference and any retention obligations. Transfer outstanding authority duties to a separately verified operator.
2. Use the [audited provisioning procedure](V02_BACKEND.md) with role citizen, department null, enabled false and a non-personal reason. Confirm the disabled identity and account audit entry. Revoke Auth sessions. Verify the old session is denied and a fresh sign-in cannot restore access. Allow existing 60-second media links to expire.
3. Review identifiers in Auth, reports, evidence, logs, audit snapshots and backups. Withdraw public markers when appropriate. Remove unnecessary personal details only through a separately approved, logged minimization procedure. Restrict retained evidence and expire backups under the applicable retention policy.
4. Suspension preserves the UUID binding and immutable history. It does not erase personal information. Do not delete the Auth user first, detach the binding, cascade deletes or edit historical audit events. Escalate a required permanent erasure to the owner for a reviewed migration and re-registration policy. Document what remains and why.
