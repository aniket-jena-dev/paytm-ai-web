# PAI codebase audit and repair plan

12 December 2026 · Dashboard and invitation worker at `d1143fa` · Voice service at `96cfadf`

**First protect the live database. Then make simulation, audio and agent publishing reliable.** Keep real phone dispatch disabled. A successful preview describes a dry run only.

The 34 entries include reproduced bugs, issues traced in source, performance risks and cleanup candidates. Start with the fixture checks in 01 before any database-writing tests. The quickest visible fixes are 06, 07, 13 and 32. The most important data integrity checks are 02, 03, 08 and 29.

## Repair verification, 13 December

The findings below preserve the original audit. These checks used a disposable database and synthetic calls unless specified.

| Findings | Changes and checks |
| --- | --- |
| 01 | Smoke processes and the dashboard prove a shared fixture identity. A database name, server port and loopback check also guard seeding. Use a random 64-character lowercase hexadecimal PAI_FIXTURE_TOKEN only for local QA on a high port, with a database named qa, pai_test or pai_qa. |
| 02, 07, 12, 17, 18, 29 | New voice captures report PCM-relative turn offsets and chunk long transcripts. Partial capture is flagged. Legacy timing is estimated and a missing match stays untimed. Chrome verified zero initial WAV requests, one on playback and accessible controls across query transitions. Signed callback tests covered late, reordered and duplicate events. Configure PAI_PUBLIC_ORIGIN for localhost only when using the deployed database and storage. |
| 03, 04, 15, 31, 32 | Draft versions protect publish, test and update. New draft retries use tenant and operator scoped IDs. Published labels use the saved snapshot. Presets are checked at publish. Chrome verified explicit recovery after an invalid prompt. Deepgram startup without Cartesia passed with synthetic settings. |
| 05, 06, 09, 34 | Paginated campaigns and saved results, removed the revision cutoff and queried remaining contacts separately. The simulation test reached 101 same-name contacts in batches of 50, 50 and 1. Chrome verified discard and pause with unsaved dates. The IVR window is checked before reservation and dispatch. Stale attempts show an unconfirmed result. No live dialing was tested. |
| 08 | Voice service 50c8ddc isolates disconnect errors, reports recording failures, retries throttling and checkpoints transient failures in encrypted private storage on Cloud Run. Restart recovery was tested with fake storage. It scans today and yesterday in UTC. A crash before checkpointing or a concurrent storage outage can still lose an event. The private bucket needs a retention policy for the callback-retries prefix. |
| 10, 11, 14, 16, 33 | Directory links preserve filters. Metadata views link related records with independent artifact authorization. Overview cohorts are labeled. Import preview offers a review report and explains ambiguous PIN headings. |
| 13, 30 | Recipient-level queue status, rejection guidance and verified sender configuration. Resend accepted a simulator message. A real inbox remains unverified. Removing a member clears and logs only that workspace's assignments. |
| 19–25 | Migration 0009 adds seven indexes. PostgreSQL used normalized phone and email indexes and the active lead order index with 100,000 synthetic contacts. The timeline pages lightweight references before loading details and passed a 500-event check. The voice preset and upstream header waits are bounded. Shared playback still buffers a blob. Further load profiling, import contention, voice scaling and DOM profiling remain open. |
| 26–28 | Cleanup candidates remain separate from confirmed defects. |

## Scope and evidence

I inventoried both repositories, followed the main dashboard, API, database, Cloud Tasks and voice paths, and checked imports across tracked JS and TypeScript. Paths prefixed with `voice/` refer to the sibling `services/voice-agent-service/server/` directory. Source findings below follow directly from the implementation. Items marked risk need measurement or a failure test before changing infrastructure.

| Check | Result |
| --- | --- |
| Web quality | ESLint and TypeScript with unused local and parameter checks passed. Production build ready on Vercel. |
| Automated tests | 16 passed across contact import, permissions, Twilio, timing and invitation worker. 25 Python voice tests passed. |
| Browser | Chrome on localhost at 320, 375 and 1280 CSS pixels. Login, registration, both invitation entry points and shared audio entry had no document overflow or uncaught page errors. Signed-out Members redirected to login. These were entry states without valid private links. |
| Isolated UI | Playwright in Chrome rendered the real run panel, campaign draft, timeline, agent editor, contact import, members and lead directory components with compiled app CSS. The harness provided synthetic rows, mocked navigation, actions and WAV responses, and blocked other network calls. No section overflow at 320, 375, 768 or 1280 pixels in these initial states. |
| Email | Private worker health returned 403 anonymously and 204 with authentication. A local ADC task with a nonexistent delivery ID completed with 204. Resend separately accepted the PAI template for its delivery simulator. A real inbox and an authenticated production Send email action remain unverified. |
| Voice | Synthetic PCM timing benchmark and Hindi capture check below. Checked Cloud Run settings without initiating calls. |
| Limits | The execution environment rejected the combined disposable PostgreSQL and test app startup. No database-writing smoke tests ran against the shared live environment. The component checks omit the full signed-in Next.js layout and server integration. No carrier, live conversation, production load or assistive technology testing. |

### Reproduced in Chrome

| Case | Test steps | Observed |
| --- | --- | --- |
| 06 | Open a running preview, enter an end date, then clear the date back to its original value. | Pause was initially enabled and disabled after both edits. |
| 07 | Play a 40-second synthetic recording on a lead and select Notes. | Audio continued. Chrome found zero Pause controls and zero minimized players. |
| 13 | In a 375 × 800 viewport with 12 members, press Send email and simulate a rejected action. | The alert appeared about 2,104 pixels above the visible viewport, in the team list. |
| 18 | Expand the transcript, collapse, reopen and then play. | Two fetch requests for the same WAV followed by a separate media request. |
| 32 | Load a valid prompt and then select an empty file. | The file error appeared alongside the previous file's loaded status. Save stayed enabled. |

## Fix first

| ID | Finding and evidence | Fix and regression check |
| --- | --- | --- |
| 01 · Live data | The Mumbai proxy is on loopback. The hostname checks in `scripts/smoke.mjs:6–11`, `scripts/contact-campaign-smoke.mjs:5–9` and `scripts/voice-smoke.mjs:6–11` therefore accept the live database address. The scripts create fixtures. `scripts/seed.ts:12–20` checks only the workspace slug and URL presence. | Require a disposable database identity, an explicit test marker and matching app environment before writes. Reject the live proxy, live database and cloud connector configuration. Keep intentional demo seeding separate. Prove failure before the first HTTP request or SQL write using redacted fixture URLs. |
| 02 · Lost speech | `voice/recordings.py:24–47` silently limits all turns together to 7,500 UTF-8 bytes, 120 turns and 1,000 characters per turn. Feeding 30 synthetic turns of 50 repetitions of हिंदी each retained 10 entries including the partial final one. The transcript and export give no indication of missing content. | Add a completeness indicator immediately. Persist ordered chunks with IDs and final count. Preserve the signed event size limit in `app/api/voice/events/route.ts:16`. Test bilingual, interrupted, duplicate and reordered chunks and downloads. |
| 03 · Wrong revision | `features/voice/agent-editor.tsx:145–164` publishes by agent ID. `features/voice/agents.ts:51–76` unconditionally overwrites drafts and publishes whichever configuration is current. Two editors can overwrite or publish a draft they never reviewed. The campaign selector also displays the mutable agent name for historical revisions in `features/campaigns/data.ts:20–38`. | Return a draft version and require it for save, test and publish. Compare under lock, recheck membership and show a conflict with a reload or copy option. Use snapshot names for revisions. Test two tabs and a rename after publishing. |
| 04 · Invalid presets | The editor preserves saved options and allows manual entry when presets are unavailable. `features/voice/contract.ts:13–21` checks syntax. Publishing does not perform the provider compatibility check that `voice/service.py:337–346` performs at provisioning. | Keep draft saving available offline. Require a supported preset combination at publish, identify the unavailable field and offer a replacement. Test removed voices, unsupported combinations and a provider outage. |
| 05 · Inaccessible contacts | `features/campaigns/controls.ts` limits saved results to 50 before `app/(dashboard)/campaigns/[id]/page.tsx:133–145` removes previously simulated contacts. With 51 eligible leads, simulating the first 50 can leave the last one unreachable. | Page the results and query unsimulated eligible contacts independently. Keep the server recheck. Verify 51 and 101 contacts, repeated names, archived contacts and a new DNC entry. |
| 06 · Pause blocked | `features/campaigns/run-panel.tsx:58–71,89–92` disables every control while the schedule is dirty. Changing a date and changing it back still blocks pause. Invalid edits have no local discard action. | Make pause independent of unsaved fields, compare actual values, add Discard and keep pause available after validation errors. Verify an invalid end date, pause, refresh and resume without applying that edit. |
| 07 · Missing playback controls | `features/leads/timeline.tsx` filters away the inline player on Notes. `features/voice/recording-player.tsx:99–109` only minimizes when the pathname changes. A query-only transition can leave audio playing with no visible controls. | Track whether the active source has a mounted visible player. Show the mini player when absent. Test Calls → Notes → All, pause, close, workspace switch and keyboard focus. |
| 08 · Lost call results | `voice/service.py:149–164,185–238` stores retries in memory, drops HTTP 429 without retry, and awaits peer disconnect before publishing artifacts. A disconnect exception skips publication. Storage failure leaves no explicit recording failure state. | Isolate cleanup from capture finalization. Persist pending events and reuse their IDs. Bound retries, honor rate limits and expose a terminal storage error. Inject disconnect, upload failure, 429, restart and duplicate delivery. Require one consistent call and no duplicate recording. |

## Next user-facing fixes

| ID | Finding and evidence | Proposed behavior and check |
| --- | --- | --- |
| 09 | `features/campaigns/data.ts:13–26` caps campaigns and revisions at 100. The campaign list has no pagination and one frequently edited agent can crowd out others. | Use searchable pagination. Group by agent and offer revision history. Verify campaign 101 and an older published agent remain selectable. |
| 10 | `features/leads/directory.tsx:17` and the Back links in lead and call details omit filters, sorting and page. | Carry an allowlisted list state through details and timeline tabs. Back restores page, scroll and focus. Direct links still work. |
| 11 | `features/voice/call-records.ts:18–55` and `app/(dashboard)/calls/page.tsx:64` only expose details for browser tests. Search covers agent and outcome. Simulations and IVR rows cannot take the operator back to their lead or campaign. | Add scoped lead and campaign names and links with metadata-only detail for other call types. Test viewer and artifact permissions separately. Keep unavailable audio explicit. |
| 12 | `features/voice/refresh-call.tsx:5–11` skips timers while hidden and stops after 60 seconds even for an ongoing call. It can keep showing “Checking” with no future check. | Refresh on visibility return, stop at a terminal result and offer Retry with last check time after the budget. Test a background tab and a call longer than one minute. |
| 13 | `features/settings/forms.tsx:27–35,138,215–238` refreshes once after queueing. Errors appear in Team members above the invitation. `features/settings/data.ts` maps failures to Retry without a reason. | Show status next to the recipient, refresh pending rows with a bounded wait and give sender-specific guidance. Distinguish provider acceptance from inbox delivery. Test failure, retry and revocation. |
| 14 | `features/overview/data.ts:16–38` counts all non-sample leads in the conversion denominator. `app/(dashboard)/overview/page.tsx:83` calls those leads eligible, which can be confused with outbound eligibility. The pipeline includes samples while completed call counts exclude them. | Name the cohort explicitly and label sample inclusion. Verify with one sample, one opted-out lead, one missing phone and a verified conversion. |
| 15 | `features/campaigns/campaign-form.tsx:26–60` and `features/voice/agent-editor.tsx:85–100` have no creation request ID. A lost response followed by a retry can create duplicate drafts. | Reuse one operation ID per submission. Enforce uniqueness per workspace and return the saved ID after an ambiguous response. Test connection loss after commit. |
| 16 | `features/contact-import/import-form.tsx:284` requires editing the source file to resolve held rows. Only summary counts and accepted rows survive confirmation in `features/contact-import/server.ts:137–157`. | Offer a review report with row, reason and safe correction instructions before leaving the preview. Respect excluded private fields. Revalidate corrected rows without duplicating accepted contacts. |
| 17 | `features/voice/recording-actions.tsx:23–32` builds public URLs from the current browser origin. On localhost sharing a live recording copies a localhost URL. | Use a configured HTTPS public origin for the shared environment, keeping the token in the fragment. Disable public copy for isolated local data. Test a separate device and revocation. |

## Performance work to measure

| ID | Evidence | Change and measurement |
| --- | --- | --- |
| 18 | `features/voice/transcript.tsx:17–37` fetches a full WAV to time the transcript. Playback fetches separately and the stream is uncached. A synthetic 600-second 16 kHz stereo PCM16 WAV was 38,400,044 bytes. Four local Node runs of `estimateCues` with 120 turns and 600 spans took 110, 89, 84 and 83 ms. This is CPU time on this machine, excluding network. | Emit turn timestamps during capture. Use a worker for legacy estimation on demand. Index cues once and update the active row only. Verify zero full-audio requests on initial transcript render and time first playback on mobile. |
| 19 | `app/listen/page.tsx:16–26` waits for the entire blob. `features/voice/recording-stream.ts` applies a 45-second abort signal to the upstream stream. Risk of incomplete downloads on slow connections. | Test throttled and interrupted transfers. Use authenticated range playback with short-lived access. Keep URLs free of bearer tokens and preserve revocation. |
| 20 | `features/leads/activity.ts:13–44` loads all calls, transcripts, notes and conversions and sorts them in memory. Timeline filters run afterwards. `features/leads/data.ts:72` also loads every campaign run. | Filter and page at the database, lazy-load transcript details and test with 500 events. Compare query count, response size and time to first usable controls. |
| 21 | `features/leads/data.ts:33–59` runs five queries per page, including distinct values and eligibility counts. `features/leads/audience.ts` uses correlated lookups, substring matching and phone expressions. Import matching wraps phone and email in functions in `features/contact-import/server.ts:77–88`. | Profile 1k, 10k and 100k synthetic leads with query plans. Prioritize normalized lookup indexes and bounded filter options only where plans justify them. Measure p50 and p95 separately for search, filters and import. |
| 22 | Inspect, preview and confirm each upload and parse the workbook in `app/api/leads/import/route.ts:31–52`. Imports and audience snapshots hold the workspace lock, which other operations including pause also need. | Measure parse CPU, bytes and lock wait on a 1,000-row workbook. Reuse a short-lived, tenant-bound parsed file only if justified. Always recheck membership and duplicates at confirmation. |
| 23 | `features/voice/server.ts:30–42` places an uncached 12-second preset request on the editor render path. Saving also waits for prompt storage. | Render saved draft and versions independently. Defer provider controls and show a retry state. Test cold start, service outage and storage timeout without losing edits. |
| 24 | Cloud Run currently has one voice instance, one CPU, 1 GiB and CPU always allocated. `voice/service.py:39–44` permits four active sessions. `voice/recordings.py` can buffer 38.4 MB per call and copies PCM into WAV. Session state lives on one instance. | Measure one, two and four synthetic calls for memory, event loop stalls, first audio and disconnects. Drain before deployment. Design session routing before raising instance limits. No causal claim about past disconnects. |
| 25 | `components/dashboard-breadcrumbs.tsx:56–78` observes the entire page subtree. Playback updates change text frequently. `features/leads/directory.tsx:37–73` renders duplicate mobile and desktop lead markup. | Profile mutation callbacks and DOM size. Scope observation to heading changes and consolidate responsive rows only if semantics and keyboard navigation survive. |

## Cleanup after the fixes

26. No internal references found for the starter files `public/file.svg`, `globe.svg`, `next.svg`, `vercel.svg` and `window.svg`. Check external asset consumers, then remove in one small commit.
27. `lib/authorization.ts` exports an unused `requireOrganization`. The exported breadcrumb helper and import mapping schema appear file-local. Remove the unused wrapper and narrow exports after tests. Keep `lib/utils.ts` because the shadcn generator points to it. The dependency scan found no clear removable runtime package.
28. `components/dashboard-breadcrumbs.tsx` contains rules for settings preferences, settings team and import detail paths with no matching page. Verify intended links before pruning. The disabled Conversations, Workflows, Analytics and Integrations routes are deliberate placeholders. Keep them out of the pitch path. The two prompt templates serve distinct products.

## Additional failure cases

| ID | Finding and evidence | Proposed behavior and check |
| --- | --- | --- |
| 29 · Callback race | `app/api/voice/test-sessions/route.ts:89–110` can persist cancellation on End when the connected event is delayed or the service acknowledgement is lost. The voice service can have already started media and report completion. `app/api/voice/events/route.ts:57` ignores that result once the dashboard has made cancellation terminal. | Treat a local stop request as pending until a signed final event or bounded expiry. Separate reported outcomes from local timeout state. Test End before the connected webhook, failure of DELETE after the service accepted it, and a duplicated completion. Preserve genuine terminal events. |
| 30 · Removed owners | `features/settings/data.ts:177–182` deletes membership and clears sessions but leaves assigned leads pointing to the global user. `app/(dashboard)/leads/[id]/page.tsx:33–68` displays Unassigned until the user rejoins, when old assignments can reappear. | Offer reassignment or clear the workspace's assignments atomically with removal and log the changes. Test removing and re-adding a member with a lead in two workspaces. |
| 31 · Voice startup | `voice/settings.py:168–171` requires Cartesia credentials and a valid voice UUID even if only Deepgram is being used. `voice/service.py:304–329` always lists Cartesia as the default. This is a configuration dependency, separate from whether the account has credit. | Make TTS providers independently configurable. Publish only configured choices, reject disabled ones at publish and test, and verify a Deepgram-only startup. Keep support for old revisions explicit. |
| 32 · Wrong prompt | `features/voice/agent-editor.tsx:101–115,238–261` retains the previous filename and prompt after a replacement fails. The conflicting messages can lead an operator to save the wrong content. | Name the active prompt and failed replacement separately. Let the user explicitly keep the previous prompt or choose another file before saving. Test empty, invalid UTF-8 and oversized replacements. |
| 33 · Postal codes | The sensitive-column rule in `features/contact-import/contract.ts` marks both “PIN Code” and “Postal PIN Code” as excluded. A direct classifier test also confirmed “Postal Code” passes. | Explain the ambiguous label and suggest renaming a verified postal field to “Postal Code”. Keep authentication PINs, payment PINs and ambiguous data excluded. Verify with both postal and private synthetic columns. |
| 34 · IVR reservation | `features/campaigns/ivr-action.ts:29–55` commits the one allowed reservation before the final time-window check. The campaign page can show the test outside that window. A premature attempt can use the reservation without a call. A crash after reservation can also leave it connecting indefinitely. | Hide or explain the action outside the window and validate it under lock before reservation. Keep the final dispatch check. Reconcile stalled reservations without ever automatically redialing. Test both window boundaries, concurrent actions and provider timeout with a fake adapter. |

### Import baseline for item 22

Used the existing parser with 1,000 synthetic rows and five columns, once as CSV and once as a one-sheet XLSX. Each run parsed the same file three times and normalized and classified twice against an empty contact set, matching the inspect, preview and confirm stages. All 1,000 contacts classified as ready. Times include only local processing. Network, SQL and screen rendering were excluded.

| File | Bytes | First run | Three subsequent runs |
| --- | ---: | ---: | ---: |
| CSV | 65,820 | 153 ms | 60, 53, 58 ms |
| XLSX | 26,385 | 200 ms | 116, 97, 162 ms |

Measure database and network time before adding a file cache. The largest immediate opportunity for reducing unnecessary network traffic is the repeated audio transfer in item 18.

## Delivery order

1. **Protect test data** with item 01. Recreate the disposable app, then repeat contact, campaign, voice and invitation smoke tests. No writes against the Mumbai proxy.
2. **Prevent missing or incorrect records** with 02–04, 08, 15 and 29–31. Ship backward-compatible readers before changing voice payloads. Test previous recordings and revisions after each deployment.
3. **Rehearse the pitch** with 05–07, 09–14, 16–17 and 32–33. Import and filter contacts, create a campaign, pause and resume a simulation, then inspect its lead timeline. Use a separate recorded browser test to verify playback and sharing. Check all four roles, both themes, reduced motion, keyboard navigation and widths of 320, 375, 768 and 1440 pixels. Test email with the simulator before an approved inbox.
4. **Measure and optimize** items 18–25 one change at a time. Record baseline and post-change numbers with the same fixtures. Keep indexes additive and test on disposable data first.
5. **Remove unused code** with 26–28. Run lint, strict types, unit tests and a production build. Keep each repair independently revertible.
6. **Before any live IVR test**, resolve 34 using offline callbacks and the approved personal-number workflow. Keep batch dialing disabled.
