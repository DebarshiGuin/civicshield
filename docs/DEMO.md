# Demonstration acceptance checklist

**Academic simulation only.** There is no municipal affiliation or dispatch. Use isolated Durgapur and Bardhaman fixtures, invented descriptions and two small synthetic images without metadata, faces, plates or private locations. Never show credentials, signed links, cookies, network bodies or dashboards with secrets during recording. The presenter controls all roles. Server permissions are separate. The shared demo password still lets a participant switch roles.

## Before the meeting

- [ ] Follow [deployment and acceptance](DEPLOYMENT.md). Check project activity and usage the day before and again before the session. Confirm a fresh automatic deadline receipt **before** any manual sweep. Keep the original historical ticket unchanged until then.
- [ ] Use separate browser profiles or devices for each role. Tabs in one profile share a session. Use the canonical HTTPS domain and sign in privately. Do not use `?preview=1` for persistence. Keep a record of the test case reference, time and commit.
- [ ] Have a prepared, separate local database and already built app available per [development guide](DEVELOPMENT.md). Rehearse the local flow first. Avoid running the test harness against the rehearsal data. If hosting fails, announce the local fallback. A labelled synthetic preview can illustrate the interface only.

## Desktop acceptance and presentation order

| Actor | Action and expected evidence |
| --- | --- |
| Citizen `citizen` | On the report form choose Durgapur, demo-1, pothole and an invented description. Use a manual pin, attach a synthetic photo, submit and save the report reference. Reload and confirm pending. |
| Other citizen `citizen2` | Confirm the first report is absent. After approval, opening the other citizen's ticket and requesting its media by ID should give scoped absence (404). |
| Verifier `verifier` | Inspect the photo. A blank reason must block review. Approve with a reason. Confirm one assigned ticket in Demo Roads. Reject a separate report with a reason and confirm no ticket. |
| Staff `roads` and `drainage` | Drainage must not see the Roads ticket. In Roads add separate notes for acknowledgement, start and progress. Upload the synthetic after-photo and repair description. Confirm proof pending and no staff approval action. |
| Verifier | Reject the first proof with a reason. Check the ticket returns to work. Have Roads resubmit and review the newest proof independently. Accept with a reason. Confirm closure and the audit timeline as citizen. |
| Citizen and supervisor `supervisor` | File a complaint. Verify supervisor visibility without an automatic escalation or transfer right on this fresh ticket. Request reopening once. A second pending request must be unavailable. |
| Verifier and Roads | Approve the pending reopen with a reason. Verify the ticket is back in progress, with fresh deadlines and previous proof and events retained. |
| Administrator `admin` | Verify routing and deadline controls are admin-only. Test an unmapped ward on another synthetic case and verify it stays unassigned until the admin assigns it. Do not edit the baseline rules for this rehearsal. |
| Supervisor and admin | On the historical ticket ending in 0001 verify missed acknowledgement and resolution, both labelled with their actual source. Run the manual scheduler twice as admin. Inspect the separate run IDs and check no duplicate misses. If testing reassignment, transfer only an eligible escalated ticket and verify the old department loses access. |
| Everyone | Reload after a same-commit redeploy, verify the evidence in [deployment guide](DEPLOYMENT.md), sign out and confirm no role data is visible on refresh. |

For a short presentation show one successful path, the historical escalation and the audit timeline. Keep negative cases and rollback evidence ready for questions. Explain that SLA misses are separate from work status and that duplicate matching is outside v0.1.

## Physical phone acceptance

Record OS, browser, orientation, network and outcome. Chromium viewport tests cannot verify a physical camera, location sensor or mobile network.

- [ ] Open the stable production HTTPS URL on Android Chrome or iOS Safari. Test portrait and landscape, on-screen keyboard, zoom, scrolling, focus, error text and buttons without horizontal clipping.
- [ ] Deny location, check the warning and set a manual pin. Confirm coordinates remain editable if map tiles fail. Allow location separately and verify the accuracy display without recording or submitting real coordinates. Switch back to a synthetic pin before saving.
- [ ] Try the camera/file chooser with a synthetic printout. Cancel once. Check rejection for an unsupported file and for a file over 3 MiB. Use a metadata-free JPEG, PNG or WebP below the limit for the actual upload.
- [ ] Submit, reload over a second connection and check the same reference. Confirm a different role can view authorized evidence. Verify a second citizen cannot. Check proof selection and submission on staff mobile.
- [ ] Interrupt connectivity during a disposable case. Verify a clear failure and no invented success. Check the saved reference before retrying an unchanged request. Sign out, reload and verify protected screens require login. Restore device permissions.

Use the shutdown and credential retirement steps in [Stage C](DEPLOYMENT.md) after the demonstration.
