# Pilot acceptance

Use isolated accounts and synthetic evidence in a disposable project for all mutations. Keep credentials and private data out of recordings.

## Preflight

- [ ] Record the exact commit, both CI results and the isolated environment being shown.
- [ ] Complete the [operator checks](V02_BACKEND.md). Verify actual Google sign-in, cancellation, refresh and logout. Simulated provider records in CI cannot validate these.
- [ ] Prepare separate browser profiles for independently provisioned accounts. Keep one anonymous profile. Tabs in one profile share cookies.
- [ ] Confirm approved city coverage, ward mapping, an active department, a matching rule and deadlines. Check a completed five-minute scheduler run before any manual sweep.
- [ ] Prepare two metadata-free non-personal images under 2 MiB each. Keep secrets, signed URLs, cookies and personal locations off-screen.

## Role walkthrough

Use a single case for the main sequence. Record its reference so every tester can identify the same ticket. Choose a covered pin and a category with a matching rule, such as a pothole, for the first run.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 · Visitor | Deny location access, select the city and filter the map. | Browsing works without sign-in. Private reports and reporter details stay hidden. |
| 2 · Citizen | Sign in, mark the hazard, attach a test image and submit once. Reload **My reports**. | The report keeps its reference and stays pending. The visitor sees no new marker. |
| 3 · Verifier | Check the original, approve with a reason and publish a safe summary at an approximate location. Withhold the photo. | A ticket reaches the expected department. The visitor sees the reviewed summary and an approximate pin, without the original image. |
| 4 · Department staff | Acknowledge the ticket, start work, post progress and submit a repair photo. | The timeline records progress. The ticket waits for independent review. Staff cannot close it. |
| 5 · Verifier | Review the latest proof and accept it with a reason. | The ticket closes. The citizen can see the decision after refreshing the timeline. |
| 6 · Citizen | File a complaint. Then request reopening. | The complaint alone leaves the ticket closed. The reopening request awaits a verifier. |
| 7 · Supervisor | Find the complaint and inspect a separate overdue case if available. | The complaint links to the right ticket. A missed deadline appears separately from the work status. |
| 8 · Verifier | Approve the pending reopening while the original department is active. | Work resumes with the same department. Prior proof and events remain in the timeline. |
| 9 · Administrator | Inspect the department, ward rule and deadlines for the case. | The configuration explains the original assignment. Leave the rules unchanged. |

If any step fails, record the role, step, expected result and observed result. Remove personal details, credentials and signed links from any supporting screenshots.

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
