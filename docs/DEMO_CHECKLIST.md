# CivicShield v0.1 — Pre-Presentation Checklist

Run through this checklist 15–30 minutes before the mentor review.

## Environment & backend readiness
- [ ] Supabase Free project is **awake / healthy** (not paused) and within free-tier DB/Storage quotas.
- [ ] `https://civicshield-pwa.vercel.app/api/health` returns `200` with `{"data":{"status":"ok","stage":"A"}}`.
- [ ] Production environment has `DEMO_ENABLED=true` (re-check `/login` responds without `503`).
- [ ] Cron job `civicshield-deadlines` (`*/5 * * * *`) has at least one recent successful automatic run recorded in `scheduler_runs`.
- [ ] Keep `DEMO_ACCESS_SECRET` in a password manager (off-screen during screen sharing/recording).

## Browser profiles & synthetic assets
- [ ] Prepare separate browser profiles (or incognito windows) for:
  - [ ] `citizen` (plus `citizen2` if demonstrating isolation)
  - [ ] `verifier`
  - [ ] `roads` (plus `drainage` if demonstrating department isolation)
  - [ ] `supervisor`
  - [ ] `admin`
- [ ] Confirm **none** of the presentation tabs contain `?preview=1` (yellow preview banner must NOT be visible in live demo tabs).
- [ ] Prepare 2–3 small metadata-free **synthetic** images (JPEG/PNG/WebP, well under 3 MiB each) for:
  - [ ] Initial hazard report photo
  - [ ] First after-repair proof (to reject)
  - [ ] Second after-repair proof (to accept)
- [ ] Confirm the historical overdue ticket ending in `0001` is intact and visible in `supervisor` (and know whether its escalations were logged by `cron` or `manual`).

## Screen-share & device hygiene
- [ ] Zoom browser to comfortable readability (100–125%), close unrelated tabs and notifications.
- [ ] Verify audio/display and test one quick **Refresh link** click for a signed photo URL (do not copy signed URLs onto shared slides).
- [ ] Confirm mobile view (375px or phone browser) loads `/login` and `/citizen/report` cleanly if demonstrating phone capture/GPS fallback.
- [ ] Keep [MENTOR_DEMO.md](MENTOR_DEMO.md) open on a second window/sheet for reference (without exposing secrets).

## Fallback readiness
- [ ] Pre-built local app + local Supabase (or clear note to audience if switching to `/citizen?preview=1` UI-only mode).
- [ ] Know troubleshooting responses: `503` (wake DB/enable demo), `429` (wait 60s), expired photo (**Refresh link**), blank map tiles (enter lat/lng manually).

## Post-demo cleanup (after evaluation)
- [ ] Sign out of all demo browser profiles.
- [ ] Set `DEMO_ENABLED=false` and redeploy Vercel Production (verify `/api/me` returns `503`).
- [ ] Rotate `DEMO_ACCESS_SECRET` and `SESSION_SECRET` (and follow shutdown steps in [STAGE_C.md](STAGE_C.md)).
