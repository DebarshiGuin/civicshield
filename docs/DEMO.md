# v0.2 acceptance checklist

Use [preflight](DEMO_CHECKLIST.md) and the [five-role walkthrough](MENTOR_DEMO.md) on an isolated project. Keep credentials and private evidence out of recordings.

## Additional acceptance checks

- [ ] Verify anonymous access to public markers and denial of private records. Try an authority URL as a citizen and a different department's ticket as staff. Confirm private media remains inaccessible.
- [ ] Confirm disabled cities and external pins fail. Approve a private report and reject a separate one. Neither should produce a marker. A rejected report must have no ticket.
- [ ] Check that a missing routing match leaves work unassigned for admin review. Reject a proof, resubmit and check only the current proof can close the ticket.
- [ ] On eligible escalated work verify transfer removes the previous department's access. Check repeated sweeps do not duplicate the same deadline miss in one cycle.
- [ ] Confirm saved references and event history survive a restart. Expire an isolated session, refresh the queue and verify sign-in is required.

## Physical phone acceptance

Record OS, browser, orientation, network and outcome. Chromium viewport tests cannot verify a physical camera, location sensor or mobile network.

- [ ] Open the stable production HTTPS URL on Android Chrome or iOS Safari. Test portrait and landscape, on-screen keyboard, zoom, scrolling, focus, error text and buttons without horizontal clipping.
- [ ] Deny location, check the warning and set a manual pin. Confirm coordinates remain editable if map tiles fail. Allow location separately and verify the accuracy display without recording or submitting real coordinates. Switch back to a synthetic pin before saving.
- [ ] Try the camera/file chooser with a synthetic printout. Cancel once. Check rejection for an unsupported file and automatic resizing for a supported photo over 3 MiB. Use a metadata-free JPEG, PNG or WebP below the limit for the actual upload.
- [ ] Submit, reload over a second connection and check the same reference. Confirm a different role can view authorized evidence. Verify a second citizen cannot. Check proof selection and submission on staff mobile.
- [ ] Interrupt connectivity during a disposable case. Verify a clear failure and no invented success. Check the saved reference before retrying an unchanged request. Sign out, reload and verify protected screens require login. Restore device permissions.
