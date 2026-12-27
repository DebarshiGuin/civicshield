# Pilot acceptance

Use isolated accounts and synthetic evidence in a disposable project for all mutations. Keep credentials and private data out of recordings.

## Preflight

- [ ] Record the exact commit, both CI results and the isolated environment being shown.
- [ ] Complete the [operator checks](V02_BACKEND.md). Verify actual Google sign-in, cancellation, refresh and logout. Simulated provider records in CI cannot validate these.
- [ ] Prepare separate browser profiles for independently provisioned accounts. Keep one anonymous profile. Tabs in one profile share cookies.
- [ ] Confirm approved city coverage, ward mapping, an active department, a matching rule and deadlines. Check a completed five-minute scheduler run before any manual sweep.
- [ ] Prepare two metadata-free non-personal images under 2 MiB each. Keep secrets, signed URLs, cookies and personal locations off-screen.

## Role walkthrough

1. **Visitor** — Open the map, deny location, select a city manually and filter the markers. Compare a generalized marker with an explicitly approved public record. Confirm reporter identity and original files remain private.
2. **Citizen** — Sign in with Google. Choose an approved location, enter a fictional hazard and attach a non-personal image. Submit once. Save the reference, refresh and show the pending report. Confirm it is absent from the public map.
3. **Verifier** — Inspect the private image and approve the report with a reason. For a safe example, write a moderated summary and explicitly allow approximate publication. Withhold the photo unless reviewed. Show the generalized marker in the visitor profile. Show department assignment or explain the manual fallback.
4. **Staff** — Acknowledge the assigned ticket, start work, add progress and upload an after-photo. Staff cannot close their own work. Switch to the verifier to review the current proof and approve closure with a reason.
5. **Citizen** — Refresh the timeline. File a complaint and request reopening. Show the verifier reviewing the current request. Reopening preserves the previous proof and events.
6. **Supervisor and administrator** — Show complaint visibility and a separate overdue case if available. Distinguish an escalation from a work status change. Show the admin routing and deadline controls. Do not edit active rules just for the presentation.

## Additional acceptance checks

- [ ] Verify anonymous access to public markers and denial of private records. Try an authority URL as a citizen and a different department's ticket as staff. Confirm private media remains inaccessible.
- [ ] Confirm disabled cities and external pins fail. Approve a private report and reject a separate one. Neither should produce a marker. A rejected report must have no ticket.
- [ ] Check that a missing routing match leaves work unassigned for admin review. Reject a proof, resubmit and check only the current proof can close the ticket.
- [ ] On eligible escalated work verify transfer removes the previous department's access. Check repeated sweeps do not duplicate the same deadline miss in one cycle.
- [ ] Confirm saved references and event history survive a restart. Expire an isolated session, refresh the queue and verify sign-in is required.

## Physical phone acceptance

Record OS, browser, orientation, network and outcome. Chromium viewport tests cannot verify a physical camera, location sensor or mobile network.

- [ ] Open the isolated HTTPS rehearsal URL on Android Chrome or iOS Safari. Test portrait and landscape, on-screen keyboard, zoom, scrolling, focus, error text and buttons without horizontal clipping.
- [ ] Deny location, check the warning and set a manual pin. Confirm coordinates remain editable if map tiles fail. Allow location separately and verify the accuracy display without recording or submitting real coordinates. Switch back to a synthetic pin before saving.
- [ ] Try the camera/file chooser with a synthetic printout. Cancel once. Check rejection for an unsupported file and automatic resizing for a supported photo over 3 MiB. Use a metadata-free JPEG, PNG or WebP below the limit for the actual upload.
- [ ] Submit, reload over a second connection and check the same reference. Confirm a different role can view authorized evidence. Verify a second citizen cannot. Check proof selection and submission on staff mobile.
- [ ] Interrupt connectivity during a disposable case. Verify a clear failure and no invented success. Check the saved reference before retrying an unchanged request. Sign out, reload and verify protected screens require login. Restore device permissions.
