# CivicShield v0.2 operator guide

Academic pilot only. No municipal affiliation or emergency dispatch. Do not enable reporting before approving geographic coverage and evidence handling.

## Configure Google and Supabase

1. Use a dedicated Supabase project. Back up PostgreSQL and private Storage separately. Review migration history and the dry run. On the specified v0.1 baseline only the three 20261224 migrations should be pending. On the original v0.2 integration baseline expect only 20261224000300. See the [backend audit and coverage checks](BACKEND_AUDIT.md) before proceeding. Take the old app offline for cutover. These migrations preserve internal IDs and history, disable unlinked identities, and archive **all** v0.1 cases, departments and routing rules. Stop if any records need a different classification. After owner review run the approved migrations without a seed and verify with `scripts/check-deployment.sql`. Never reset hosted data or run test scripts there. Do not revert to the old login against the upgraded database.
2. In Google Cloud choose **Google Auth Platform → Branding, Audience and Data Access**. Configure consent and test users as applicable. Request only openid, email and profile. Under **Clients**, create a Web application. Set authorized JavaScript origin to `https://civicshield-pwa.vercel.app`. Set authorized redirect URI to `https://<project-ref>.supabase.co/auth/v1/callback` using the exact callback shown in Supabase. Store the client ID and secret only in Supabase Authentication → Providers → Google. Keep nonce verification enabled.
3. Enable Google and new signups. Disable email/password, passwordless email, phone, anonymous, SSO, manual account linking and all other providers. Keep the Auth rate limits. Under URL Configuration set Site URL to `https://civicshield-pwa.vercel.app`. Allow redirect `https://civicshield-pwa.vercel.app/api/auth/callback?flow=*`. Only the per-request UUID varies. Remove broad preview redirects. For separate local development use `http://localhost:3000` and `http://localhost:3000/api/auth/callback?flow=*` on a separate project.
4. Use Node 24 and the npm lockfile. Vercel Production only, with system environment variables enabled, set `APP_ORIGIN=https://civicshield-pwa.vercel.app`, `SUPABASE_URL=https://<project-ref>.supabase.co`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `PUBLIC_API_SECRET` (independent random 32 bytes as 64 hexadecimal characters). No trailing slashes or NEXT_PUBLIC prefixes. Remove the three obsolete demo/signing variables. No credentials in preview. Keep the private schema outside the Data API.
5. Rehearse Google login, cancellation, session refresh, logout and role revocation on the integrated release. Check the first identity is a citizen. The server requires a current Auth session with OAuth authentication and a confirmed Google identity. The automated local fixture simulates those external provider records, so this live check is essential. For rollback, stop traffic, disable coverage and use a reviewed compatible build. Keep historical backups isolated.

## First administrator and staff

After first Google sign-in, independently verify the person's identity, assignment authorization, Google provider and UUID under Authentication → Users. As the database owner in SQL Editor, substitute that exact UUID and a real approval reference. Never use an email selector or client metadata.

```sql
select civic_private.provision('<verified-auth-uuid>'::uuid, 'admin', null, true, '<approval reference>');
```

Only the owner runs this procedure. For staff supply an active department UUID as the third argument. For citizen, supervisor, admin and verifier pass null. To revoke authority provision citizen with null. To disable access set the fourth argument false. Review before/after snapshots in `civic_private.account_audit`. Revoke Auth sessions separately before re-enabling a suspended account.

## Coverage, routing and quotas

Both cities start disabled. Initial viewports are display hints. No authoritative ward or city geometry is bundled. Obtain licensed, verified WGS84 GeoJSON or a documented owner-approved approximate pilot polygon. Confirm longitude/latitude order, coverage and validity. Record source, date and approval. Example template for one reviewed geometry, never a bounding box inferred from the viewport.

```sql
update civic_private.areas
set boundary = extensions.st_multi(extensions.st_geomfromgeojson('<approved GeoJSON geometry>')),
    provenance = '<source, version, licence or approximate pilot approval>',
    approved_by = '<owner reference>', approved_at = now(), enabled = true
where city = 'bardhaman' and not enabled and boundary is null;
```

This example is for first-time Burdwan configuration. Check that exactly one row changed. For existing coverage or a different city follow the [owner checks](BACKEND_AUDIT.md#owner-only-coverage-procedure). Verify one covered pin, an exterior pin and map bounds. Load verified ward multipolygons with source in `civic_private.wards` before configuring matching department rules. Missing or ambiguous coverage within a city yields unmapped and manual assignment. Disable a city with enabled=false to stop new reports and hide its map markers. Existing private cases remain accessible.

Map requests share quotas of 60 per client per minute and 1,200 globally. The server trusts Vercel's overwritten forwarding header only on Vercel. Other hosts share one client bucket. Database windows store daily keyed digests, pruned on subsequent requests. Verify proxy behavior and review quota usage before broad access. Confirm the installed five-minute job records finished runs in scheduler_runs.

[Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client) · [API contracts](API_CONTRACTS.md)
