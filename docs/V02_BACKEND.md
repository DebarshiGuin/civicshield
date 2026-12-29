# CivicShield pilot operator guide

Academic pilot only. No municipal affiliation or emergency dispatch. Do not enable reporting before approving geographic coverage and evidence handling.

## Configure Google and Supabase

1. Use a dedicated Supabase project. Follow the [release-specific backup, approval and migration procedure](DEPLOYMENT.md). Apply files in [ledger order](DATABASE.md) without a production seed. Never reset hosted data or use tests on a hosted project. The v0.1 upgrade archives all old cases, departments and routing rules and disables unlinked identities. Review this classification before upgrading a legacy installation.
2. In Google Cloud choose **Google Auth Platform → Branding, Audience and Data Access**. Configure consent and test users as applicable. Request only openid, email and profile. Under **Clients**, create a Web application. Set authorized JavaScript origin to `https://civicshield-pwa.vercel.app`. Set authorized redirect URI to `https://<project-ref>.supabase.co/auth/v1/callback` using the exact callback shown in Supabase. Store the client ID and secret only in Supabase Authentication → Providers → Google. Keep nonce verification enabled.
3. Enable Google and new signups. Disable email/password, passwordless email, phone, anonymous, SSO, manual account linking and all other providers. Keep the Auth rate limits. Under URL Configuration set Site URL to `https://civicshield-pwa.vercel.app`. Allow redirect `https://civicshield-pwa.vercel.app/api/auth/callback?flow=*`. Only the per-request UUID varies. Remove broad preview redirects. For separate local development use `http://localhost:3000` and `http://localhost:3000/api/auth/callback?flow=*` on a separate project.
4. Use Node 24 and the npm lockfile. Vercel Production only, with system environment variables enabled, set `APP_ORIGIN=https://civicshield-pwa.vercel.app`, `SUPABASE_URL=https://<project-ref>.supabase.co`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `PUBLIC_API_SECRET` (independent random 32 bytes as 64 hexadecimal characters). Set a separate `CRON_SECRET` for [media maintenance](#abandoned-uploads). No trailing slashes or NEXT_PUBLIC prefixes. Remove the three obsolete demo/signing variables. No credentials in preview. Keep the private schema outside the Data API.
5. Rehearse Google login, cancellation, session refresh, logout and role revocation on the integrated release. Check the first identity is a citizen. The server requires a current Auth session with OAuth authentication and a confirmed Google identity. The automated local fixture simulates those external provider records, so this live check is essential. Use only a reviewed compatible build for rollback. Preserve approved coverage. Keep historical backups isolated.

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

This example is for first-time Burdwan configuration. Check that exactly one row changed. For existing coverage or a different city follow the [owner checks](V02_BACKEND.md#owner-only-coverage-procedure). Verify one covered pin, an exterior pin and map bounds. Load verified ward multipolygons with source in `civic_private.wards` before configuring matching department rules. Missing or ambiguous coverage within a city yields unmapped and manual assignment. Disable a city with enabled=false to stop new reports and hide its map markers. Existing private cases remain accessible.

Hazard queries allow 60 requests per client per minute and 1,200 globally. Service-area availability has separate counters of 180 per client and 1,800 globally per minute. The server trusts Vercel's overwritten forwarding header only on Vercel. Other hosts share one client bucket. Database windows store daily keyed digests, pruned on subsequent requests. Verify proxy behavior and review quota usage before broad access. Confirm the installed five-minute job records finished runs in scheduler_runs.

[Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client) · [API contracts](API_CONTRACTS.md)

### Submissions and evidence

Select the hazard explicitly with GPS, a map click or both coordinate fields. Changing cities clears the pin. Accuracy worse than 100 m prompts a warning. PostGIS checks the submitted pin independently of the viewport.

Select one JPEG, PNG or WebP of at most 25 MiB. Export HEIC to JPEG first. The browser reads orientation and retains small compatible files up to 800 KiB and a 2,400 px edge. Larger images use adaptive WebP or JPEG, without upscaling. Inspect detail before submitting. The server validates a single frame up to 24 MP and 2 MiB and independently re-encodes it with metadata removed. Reopen an old installed client before submitting a large image. Keep historical evidence in place.

| Per account | Limit |
| --- | --- |
| Reserved or uploaded images | 40 per rolling hour, at most 8 outstanding unlinked |
| Reports | 15 per rolling hour |
| Complaints | 10 per rolling hour |
| Reopen requests | 6 per rolling hour |

Writes serialize per actor. Failed transactions roll back and workflow receipts replay without another insert. Keep the returned media ID when retrying a submission. A separate multipart upload is a new reservation.

For HTTP 429 respect Retry-After. The values are conservative upper bounds for a quiet account, 3,600 seconds for the hourly limit or 86,400 seconds for unused reservations. Existing reservations can still be linked. For unexpected failures correlate the X-Request-Id header with the server operation and error class. Never paste raw URLs, photos, cookies or request contents into incident notes.

## Abandoned uploads

Set an independent 32-byte random secret encoded as 64 hexadecimal characters in Vercel Production as `CRON_SECRET`. The [daily job](../vercel.json) invokes `GET /api/cron/media` with Vercel's bearer header during the 02:00 UTC hour. Requests without valid authorization fail closed. See [Vercel scheduling](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) and [authorization](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs).

- Unlinked uploads become eligible after 24 hours. Report and proof links protect evidence permanently, including rejected and historical submissions. An upload error quarantines the reservation for one hour to allow a timed-out write to settle.
- Daily maintenance and an administrator's manual deadline check each claim at most 100 files globally. Uploads also check up to ten for that actor. The five-minute database job handles deadlines only. Eligibility is not a guaranteed deletion time.
- The worker checks references under lock, removes only claimed objects through the Storage API and confirms absence before removing metadata. Failed or interrupted claims become eligible again after one hour. Monitor the daily job, sanitized `mediaCleanup` and `mediaSweep` logs and the age of unlinked rows. An admin deadline check can succeed even when opportunistic cleanup fails. Correct the failure and retry through the next sweep. Never delete evidence directly.

## Owner-only coverage procedure

1. In Vercel inspect the production domain, deployed Git SHA and production SUPABASE_URL project reference. Compare with the intended Supabase project in Dashboard. Do not paste credentials. On a mismatch stop and correct environment selection before touching coverage. Check [migration and backup gates](DEPLOYMENT.md). Run scripts/check-deployment.sql only after the reviewed migration ledger matches.
2. In that project's SQL Editor run this read-only query. Expect exactly one row.

```sql
select city, label, enabled, boundary is not null as has_polygon,
       extensions.st_isvalid(boundary) as valid,
       extensions.st_isempty(boundary) as empty,
       extensions.st_srid(boundary) as srid,
       extensions.st_astext(extensions.st_envelope(boundary)) as extent,
       provenance, approved_by, approved_at
from civic_private.areas where city='bardhaman';
```

3. If there is no approved boundary, leave reporting disabled. Obtain licensed WGS84 Polygon or MultiPolygon geometry with documented approval and check longitude/latitude order. Use the first-time template in [the operator guide](V02_BACKEND.md#coverage-routing-and-quotas) only after owner review. Never use the viewport or CI data. If a boundary already exists, review the actual geometry and provenance independently. Stop if any approval is missing, stale or disputed. For a reviewed, still-approved boundary that is intentionally being re-enabled, run the following as owner. Verify the returned row against the review before committing. Re-enabling also restores previously published markers that have not been withdrawn.

```sql
begin;
update civic_private.areas set enabled=true
where city='bardhaman' and not enabled and boundary is not null
  and extensions.st_isvalid(boundary) and not extensions.st_isempty(boundary)
  and length(trim(provenance))>0 and length(trim(approved_by))>0 and approved_at is not null
returning city, enabled, provenance, approved_by, approved_at;
-- Exactly one expected row. Finish with COMMIT only after review, otherwise ROLLBACK.
```

4. Verify the public GET again. Confirm bardhaman, Burdwan and the intended flag. For each independently known interior and exterior test pin run the query below with numeric placeholders replaced. Do not create hosted test reports. Confirm separate reviewed ward data and active routing rules before promising automatic assignment.

```sql
select enabled and extensions.st_covers(boundary,
  extensions.st_setsrid(extensions.st_makepoint(<longitude>, <latitude>),4326)) as covered
from civic_private.areas where city='bardhaman';
```

## Publication withdrawal

To withdraw an approved record and its public derivatives, the owner may run `select civic_private.withdraw_publication('<hazard UUID>'::uuid,'<display-safe reason>');` after verification. Use the hazard ID, not ticket ID. True means one marker was removed. False means already private. Previously shared copies and short-lived media URLs are not revoked retroactively.
