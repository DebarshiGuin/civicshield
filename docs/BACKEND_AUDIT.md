# Backend audit and integration handoff

Base [eb448405](https://github.com/DebarshiGuin/civicshield/tree/eb4484055b7666efbafa3b7b376aa0bd9d27e847) from [PR #14](https://github.com/DebarshiGuin/civicshield/pull/14). The line numbers describe that historical snapshot. For the current pilot and its activation checks, see [operations](DEPLOYMENT.md).

## Reporting diagnosis

The [production public read](https://civicshield-pwa.vercel.app/api/public/service-areas) returned a data array with reporting_enabled false for both cities, the old Burdwan label and default viewport values. This was a successful read, with no API error. The response cannot establish the backing project, whether a polygon is stored, or why the owner disabled reporting.

- `src/app/api/public/service-areas/route.ts:2` calls `src/lib/server/pages.ts:78`. The map quota runs before civic_areas. In `supabase/migrations/20261224000200_areas_map_queues.sql:3` enabled defaults to false. Line 86 returns the flag and either a viewport or a geometry envelope. Neither is proof of coverage.
- `src/components/public/public-map-app.tsx:578` and `src/app/citizen/report/page.tsx:118` consume that flag. Display the disabled state separately from loading, unavailable and outside coverage. A failed fetch must never enable submissions.
- `src/app/api/reports/route.ts:3` calls `src/lib/server/workflow.ts:29` for same-origin, actor, role, Zod and RPC checks. The areas migration at line 38 uses submitted longitude then latitude with ST_Covers under a shared area lock. The edge counts as covered. A hole or exterior pin fails even inside the envelope. GPS accuracy and the visitor's current position never expand coverage. Only a unique ward match can drive automatic routing.

## Findings

| Priority | Evidence at base | Impact and disposition |
|---|---|---|
| P1 operational | Areas migration lines 7 and 93 and the deployed response above | Both cities reject new submissions. Preserve fail-closed behavior. Owner approval required below. |
| P1 | `supabase/migrations/20261224000100_accounts.sql:185` permits disabling a department while line 45 refuses its staff. `supabase/migrations/20261221000300_workflows.sql:95` restricts transfers. | Open work could stall. The new migration at line 15 rejects deactivation while live tickets are open. The existing admin endpoint returns 409 CONFLICT. Resolve work or transfer eligible escalated cases first. A closed case whose department later becomes inactive requires reactivation before reopening can be approved. |
| P1 on upgrades | `supabase/migrations/20261221000100_foundation.sql:11` and line 20 make names and route keys globally unique. Accounts migration lines 9 and 103 archive and hide the original rows. | Recreating a matching live key could return 409 with no visible duplicate. New migration line 8 installs separate uniqueness per archive state before removing superseded constraints. IDs, references and history stay intact. Review table locks during cutover. |
| P2 | Foundation line 115 grants service writes beyond the RPCs in use. | Narrowed direct grants at new migration line 48. No client grants are added. Direct media DELETE remains for the server cleanup path. The deployment check now verifies write grants. |
| P2 | Areas migration lines 63 and 110 allow approved publication and city-wide suppression but provide no audited single-marker withdrawal. | Owner-only withdrawal at new migration line 30 clears both public fields and adds one event. No new route or client permission. |
| P2 | Areas migration line 14 stores the old display text. | New migration line 4 sets Burdwan. The slug, city enum, URLs and routing values stay bardhaman. |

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

## Integrator notes

- No path, enum or JSON shape change. Render the label from service areas. Refresh coverage on a rejected pin. Disabled and exterior pins share HTTP 400 BAD_REQUEST. A malformed input may also be 400. Do not assume that every 400 means outside coverage. Keep the manual pin independent of GPS. Preserve the request ID for an unchanged retry only.
- Treat 429 RATE_LIMITED with Retry-After as a quota delay and 503 UNAVAILABLE as a service/configuration failure. Show the admin's 409 CONFLICT message for open work. Timeline kind publication_withdrawn is a string in the existing Event shape.
- To withdraw an approved marker, the owner may run `select civic_private.withdraw_publication('<hazard UUID>'::uuid,'<display-safe reason>');` after verification. Use the hazard ID, not ticket ID. True means one marker was removed. False means already private. Previously shared copies and short-lived media URLs are not revoked retroactively.
- Use [the test guide](TESTING.md) for disposable Supabase. The backend integration rotates a genuine local Auth refresh token with simulated Google provider records. Live Google consent, callback, automatic hosted cookie refresh, production quotas, geographic approvals and hosted scheduler evidence still require separate checks. Review retention of unlinked uploads for users who never return. Current cleanup runs on subsequent uploads (`src/lib/server/media.ts:12`).
