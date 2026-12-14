# Mobile launch verification

**Hold the public rollout.** This checklist covers the implementation branch for #58 and #81. A green local run is evidence for the code paths below. Keep each issue open until its remaining acceptance criteria have been verified on the release candidate.

## Study and AI

| Issues | Implemented on this branch | Still required |
| --- | --- | --- |
| #35 #38 #39 | Written and true/false controls, upload status and retry, recent sessions, per-question drafts and answer reconciliation | Interrupt each stage on both phones. Check multiple outstanding uploads, slow requests and process death before a response. |
| #36 #47 #49 | The clients start in notes mode. Retrieval failures stop generation. Short technical terms are recognized. Notes-mode Coach, generated quizzes and decks validate exact excerpts against bounded passages. | Test relevance, OCR errors, ambiguous names, competing sources, selection by document and whether the cited passage actually supports the answer. Older clients can still use the compatibility mode. |
| #37 #45 #46 | Empty results become errors. Validate options and rationale, require rubric dimensions for written exam and interview grading and check all four modes in the gateway smoke test. | Run the configured aliases. Have a subject reviewer compare keys, scores and feedback to reference answers. Measure abstentions and false passes separately. |
| #41 #42 #43 #44 | Timers, deferred exam feedback, pacing advice, subject-specific review and up to two distinct interview probes | Check device clock skew, full exam navigation, weak-topic remediation and follow-up relevance under varied reasoning. |
| #48 #52 #80 | Mobile requests text-answerable questions. File picker filters formats and checks size. Metro embeds KaTeX WOFF2 fonts from the installed package into the Study DOM CSS. CI verifies every face in the export. | Check offline glyphs, scaling, code and long equations on real hardware. Coach and Quiz still need rich rendering parity. Verify camera capture, rotated photos, extraction previews and diagram support. Keep the KaTeX license and font attribution with distribution notices. |
| #50 #53 #54 | Track conversations independently, abort on unmount, detect early EOF, count successful answers and cache new decks immediately | Verify interruptions, full storage, stale deck edits and offline cold starts. Validate mastery timing across devices. |
| #56 #57 | Partial set messages and 5, 10 or 20 minute revision presets reserve a fifth for corrections | Measure first-question latency and real credit costs. Add adaptive pacing, material selection and a saved correction deck before claiming a personalized revision plan. |

Use a disposable staging account with indexed notes on Newton's second law. Confirm the upload succeeded first. The gateway smoke test writes study sessions and consumes credits. Record deployed versions, selected models, timings, costs and sanitized results. Keep tokens out of logs. Check the release aliases using a configured model environment. An empty release alias list must fail.

```sh
python -m scripts.smoke_gateway "$STAGING_URL" --token "$STAGING_ACCESS_TOKEN"
RELEASE_EVAL=1 COACH_EVAL_MODELS="$REQUIRED_MODEL_ALIASES" python -m pytest -m eval evals/test_coach_eval.py
```

The offline quality report checks the dataset and schema. It does not measure live grading. For each model include correct, partially correct, incorrect and unanswerable examples. Reject a run with missing modes, skipped required models, incorrect citations or ungradable answers counted as failures by the learner.

## Mobile, accounts and payments

| Issues | Implemented on this branch | Still required |
| --- | --- | --- |
| #40 #66 #68 #72 | Per-login cache keys, shared refresh, recoverable startup, confirmed onboarding and OIDC workspace history | Exercise revoked and rotated credentials, repeated sign-in, offline expiry, late responses and cross-device history with Logto. |
| #51 #59 #67 #69 | Release-origin check, pinned lint dependencies, higher contrast buttons, a route error screen and sanitized diagnostic event | Supply real preview and production origins, sign builds, test assistive technology, test native crash collection and verify symbolication. |
| #55 #73 #75 #76 | Pending store status, credit history matching, focus refresh, held credits, paging, closure warning and neutral pricing copy | Match receipts by transaction ID across restarts. Verify cancellation, delayed credit, duplicate webhook, refunds and concurrent equal purchases in both store sandboxes. |
| #61 #65 | Missing identity configuration stops account deletion. Public help separates hosted from self-hosted use. | Set SUPPORT_URL, PRIVACY_URL and TERMS_URL to reviewed HTTPS destinations. Verify support contact, retention and provider disclosures. Exercise partial deletion, durable retry and re-registration with a disposable identity. |

Test the same signed version on iOS and Android. Include a small display, large text, low storage and offline transitions. Attach build IDs and device OS versions to #51. A JavaScript export cannot validate store signing, native SDK configuration or entitlements.

## Storage, recovery and operations

| Issues | Implemented on this branch | Still required |
| --- | --- | --- |
| #60 #62 #63 | All-or-none queue admission, lease checks at vector writes, successful file cleanup and hourly cleanup of expired terminal jobs and orphan files | Test interrupted requests, duplicate settlement, disk pressure and concurrent re-upload during a distributed purge. Monitor staged disk usage and cleanup errors. |
| #64 #74 #77 | Persistent profile mount, local restore test, container recreation check and pgvector capability checks | Rehearse the coordinated restore below. Test existing volumes on an older extension and a rollback copy. |
| #70 #71 | Readiness probe, missing scrape alerts, bounded request labels and concurrent read regression | Verify authenticated scraping, alert routing and recovery. Run staging soak tests with real service dependencies, pool pressure and queue drain measurements. |
| #78 #79 | Web polling pauses when hidden or idle. The web build precedes API tests. Navigation caches the study shell separately from public pages. | Run the Chromium CI check and exercise installed PWA updates, expired sign-in and network recovery. |

Raw uploads are removed after successful processing. Failed files remain eligible for retry until cleanup. The default retry and terminal metadata window is seven days, controlled by JOB_RETENTION_DAYS. Active jobs are excluded. The sweep runs at worker startup and approximately hourly. Confirm the deployed value and check disk use after worker restarts.

### Restore drill for an isolated environment

1. Agree on recovery time and data loss targets. Record a common checkpoint, release SHA, schema revisions, extension version, object counts and ledger totals. Use synthetic profiles, notes, a queued upload, one completed purchase, one reservation and a closed account.
2. Pause incoming writes and payment processing at the staging boundary. Drain running workers or stop them with a recorded lease state. Retain events that arrive after the checkpoint for ordered reconciliation.
3. Take consistent database backups of app-db, billing-db and logto-db, plus jobs_data, usage_data including the billing outbox and any other file-backed stores. Include profiles_data for a file deployment. Preserve the original mount paths for queued jobs. Encrypt backups and verify checksums. Keep signing keys in the appropriate secret manager.
4. Restore into an empty, isolated network with separate credentials. Disable real notifications and external charges. Check migrations and the vector extension before enabling reads. If migration fails, return to the untouched snapshot and its matching release.
5. Verify identity-to-workspace mapping, an unrelated account boundary and closure records. Reconcile ledger balances and reservations against the checkpoint. Replay synthetic payment notifications twice and verify one credit. Resume the queue and confirm exactly one indexed copy, one settlement and cleanup.
6. Record elapsed time, unrecovered records, oldest pending job, discrepancies and corrective actions. Keep traffic paused if identity or payment state is inconsistent. Require an independent reviewer to sign off on the measured results.

For the local concurrency regression run tests/test_mobile_read_load.py with APP_TEST_DATABASE_URL pointing to a **disposable test database**. The fixture truncates test tables. The test runs eight in-process clients for 128 reads. Never point it at a live or shared database. A separate staging rehearsal should increase traffic in steps and stop on cross-account results, duplicate charges, sustained errors, pool exhaustion or a growing backlog. Agree on latency and error limits before that rehearsal.
