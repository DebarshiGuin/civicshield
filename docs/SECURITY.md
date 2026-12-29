# Security

Google is the sole production identity provider. The [operator guide](V02_BACKEND.md) covers activation and role provisioning. The server binds the PKCE callback to a short-lived browser nonce, verifies Supabase claims and checks the corresponding Auth session, OAuth method, Google identity, account status and current role in PostgreSQL. Role changes are owner-only and audited. Supabase cookies are HttpOnly, SameSite=Lax and Secure over HTTPS. Session deletion revokes the local Auth session. Mutations require the exact configured Origin. Keep the Auth provider's rate limits enabled.

Public endpoints expose approved fields only. Existing markers use a 0.005 degree grid. A verifier may approve an exact pin and ward, use the grid or withhold both pin and ward. Do not identify people in public summaries or department names. Reviewers should withhold any unsafe material. Time, landmarks and even approximate areas may identify a site.

The public derivative is rendered from private evidence on demand. The verifier checks a preview with the same opaque pixel masks. A repair image requires separate approval and disappears on reopening. The server checks publication again before returning image bytes, marks them no-store and disables local image optimization. No Storage path, private link or overlay accompanies those bytes. Withdrawal prevents new downloads. It cannot erase previous downloads or screenshots.

Profile changes use the current server identity, strict input and a same-origin PATCH. Only citizens may change their own display names. Verified email, role, department and user IDs cannot be set by this endpoint. Treat display names as untrusted. An unsigned, one-use preference cookie carries only validated appearance and city defaults.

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

Evidence previews expire in the interface. Proof uploader IDs are only returned to verifiers for independent-review checks. API clients discard raw network exceptions. Upstream fetches have a 10-second deadline per exchange. The UI allows 25 seconds for JSON and 45 for multipart. A timeout can occur after the server commits. Refresh and retry the identical operation with the same request ID. Do not blindly retry file uploads. Images claiming more than 50 megapixels are rejected before browser decoding. The independent server limit remains 24 megapixels.

For an ambiguous result, check the queue or timeline before repeating the identical operation. The client keeps up to 32 account-scoped request and upload IDs with fingerprints in session storage for one hour. It stores no form text or image bytes there. A same-tab reload can recover an identical retry. Closing the tab, changing the payload, unavailable storage or another device can defeat this safeguard. An upload with no returned ID may need a new reservation. There is no automatic offline replay. On logout discard the pending references. Repair drafts remain in memory for their ticket during the workspace session.

Public views drop details when hidden and revalidate on return. Withdrawal blocks new retrieval but cannot erase previously downloaded copies. Private evidence disappears immediately on removal or loss of access, without an exit transition.
