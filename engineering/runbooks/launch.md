# Mobile launch verification

**Hold the public rollout.** This checklist covers the implementation branch for #58 and #81. A green local run is evidence for the code paths below. Keep each issue open until its remaining acceptance criteria have been verified on the release candidate.

The [readiness scorecard](scorecard.md) and [acceptance audit](acceptance.md) give the evidence and the outstanding checks for each target.

## Configuration before a release build

Run these checks in separate environments. The hosted command runs at the repository root on the server or deployment runner with injected Compose settings. The mobile command runs at the repository root with the public EAS variables for the selected environment. Keep server credentials out of mobile builds. Both commands exit nonzero on missing inputs and report only variable names.

```sh
python -m scripts.launch_config hosted
python -m scripts.launch_config mobile
```

The checks validate configuration shape. Also open all three public links signed out, test the support channel, compare the mobile API origin to the intended deployment, and verify that each listed pack resolves to the correct item and currency in both stores. Check provider disclosures, backup expiry and retained billing records with the operator. A sign-in management client is required for hosted deletion. A pending closure blocks ordinary API requests and preserves the retry and status endpoints. The closure table retains only a one-way workspace digest and stage. Never infer a completed purge from the absence of a sign-in alone.

## Study and AI

| Issues | Implemented on this branch | Still required |
| --- | --- | --- |
| #35 #38 #39 | Typed controls, per-file status and retry, recent sessions, per-question drafts and replay protection for starts and grades | Interrupt each stage on both phones. Check multiple outstanding uploads, slow requests and process death before a response. |
| #36 #47 #49 | The clients start in notes mode. Retrieval failures stop generation. Web and mobile Coach, Quiz and Cards can restrict practice to an indexed filename before ranking. Files with identical names still share that filter. Short technical terms are recognized. Notes-mode Coach, generated quizzes and decks validate exact excerpts against bounded passages. | Test relevance, OCR errors, ambiguous names, competing sources, selection by document and whether the cited passage actually supports the answer. Older clients can still use the compatibility mode. |
| #37 #45 #46 | Empty results become errors. Validate options and rationale, require rubric dimensions for written exam and interview grading and check all four modes in the gateway smoke test. | Run the configured aliases. Have a subject reviewer compare keys, scores and feedback to reference answers. Measure abstentions and false passes separately. |
| #41 #42 #43 #44 | Server clock synchronization, deferred exam feedback, skip and revisit, early submission, topic scores, and two interview probes at most | Check device clock skew, full exam navigation, weak-topic remediation and follow-up relevance under varied reasoning. |
| #48 #52 #80 | Mobile requests text-answerable questions. File picker filters formats and checks size. Metro embeds KaTeX WOFF2 fonts from the installed package into the Study DOM CSS. CI verifies every face in the export. | Check offline glyphs, scaling, code and long equations on real hardware. Try the formatted question view in Coach and Quiz and return to a draft. Verify camera capture, rotated photos, extraction previews and diagram support. Keep the KaTeX license and font attribution with distribution notices. |
| #50 #53 #54 | Separate mobile drafts, drain partial replies on Stop, mark incomplete answers, preserve fresh decks on cache failure and serialize mastery writes | Verify interruptions, full storage, stale deck edits and offline cold starts. Validate mastery timing across devices. |
| #56 #57 | Both quiz clients offer continuation and cancellation. Revision presets reserve a fifth of 5, 10 or 20 minutes for corrections | Measure first-question latency and real credit costs. Verify that a correction deck works offline after saving. Validate adaptive pacing and explicit material selection. |

### Offline updates and interrupted streams

Run `npm run build` from the frontend directory so the build stamps a new worker revision when the shell changes. From the repository root, run `python -m scripts.check_offline` against the built app on loopback port 8018. Run `python -m scripts.check_offline_upgrade` to exercise the shipped worker on a temporary origin. A missing script and a response with the wrong MIME type must each leave the original version available in a fresh offline tab. A complete upgrade must replace it. Profile requests must always require the network.

On an installed phone, repeat with a real update, network interruption, sign-out and account change. In Chat, Code and Study Agent, interrupt the reply after the first token. Check that the partial reply remains visible. **Edit and retry** must restore the original question without sending it. A new thread must have a distinct identifier.

### Deck gestures and artwork

1. Open the installed app in light and dark mode. Inspect the hummingbird in the launcher mask and on startup. Verify the illustrated tutor, notes, code, quiz and empty deck screens with large text.
2. Open a three-card deck. Verify the fan settles on press and the next question stays hidden during a flip. Scroll a long answer and then swipe horizontally from its text. A short drag or interruption should return the same card. A committed swipe and a simultaneous tap must count once.
3. Mark one card for review. Check the score and repeat only that card, then restart the full deck. Repeat with reduced motion and a screen reader. Verify the hidden faces stay silent.
4. Simulate a failed load, retry and reopen. Reject a web save and verify both fields remain editable. Repeat offline with and without a cached deck. Capture device and browser versions, frame timings and screen-reader behavior under #101.

### Avatar and profile checks

1. Start with a fresh synthetic profile. Choose **Pick avatar** before entering a name. Change character, turn the head and choose a colour. **Done** should return to setup without writing a profile.
2. Complete the study questions, go back from the last page and return. Shuffle and submit immediately. The saved portrait should match the last visible selection. Reject the first request and verify retry preserves the draft.
3. Reload Account with billing disabled. Select the avatar, change only its appearance and save. Verify the name, level, subjects, goal and study history are unchanged. Repeat with an older monogram and cancel before saving.
4. Run the responsive browser check and both mobile exports. Check image decoding, large text, reduced motion, focus order and tap targets on both signed platforms. Confirm the same portrait returns after a cold start and disappears on logout.

### Local regressions before staging

- For #43 and #57, start a diagnostic with a selected source and each of the 5, 10 and 20 minute budgets. Check the correction allowance after reopening. Delay grading across the deadline. A learner can see pacing during the exam and gets topic priorities only after completion. Check confident mistakes, untouched objectives and local retries that leave the first quiz score unchanged.
- For #52, run `python -m scripts.check_ocr` with Tesseract installed. Inspect the extracted formula and diagram labels on the upright and sideways fixtures. In Study, use **Check extracted text** on a recent scan. The first excerpt comes from the active workspace and disappears from the preview endpoint when its chunk is removed. Possible labels are extra OCR guesses for review and stay outside indexed text. The primary excerpt is still indexed automatically. Review full images and low-confidence text before trusting marks.
- For #93 and #94, run `python -m pytest tests/test_code_assistant.py tests/test_quiz_eval_contract.py -q`. Repeat the separate live suite with a fresh working directory, synthetic notes, a disposable store and explicit model aliases. Keep failures in the denominator. The quiz gate requires at least three distinct valid items out of five requested. An HTTP failure during generation blocks the grading check.

Use a disposable staging account with indexed notes on Newton's second law. Confirm the upload succeeded first. The gateway smoke test writes study sessions and consumes credits. Record deployed versions, selected models, timings, costs and sanitized results. Keep tokens out of logs. Check the release aliases using a configured model environment. An empty release alias list must fail.

```sh
python -m scripts.smoke_gateway "$STAGING_URL" --token "$STAGING_ACCESS_TOKEN"
RELEASE_EVAL=1 EVAL_MODELS="$REQUIRED_MODEL_ALIASES" STORAGE_BACKEND=files AUTH_MODE=tokens BILLING_ENABLED=false python -m pytest -m eval evals --junitxml=grading.xml
```

The offline quality report checks the dataset and schema. It does not measure live grading. For each model include correct, partially correct, incorrect and unanswerable examples. Reject a run with missing modes, skipped required models, incorrect citations or ungradable answers counted as failures by the learner.

The second command uses isolated local files and the configured provider. Gateway model calls may cost money even with app billing disabled. Supply a single explicit comma-separated list in `EVAL_MODELS`. The older `COACH_EVAL_MODELS` is supported if the lists agree. Omit the older variable when switching environments. Each alias must pass twelve paired grades, one conflict abstention, two Code cases, two quiz cases and three API journeys. Filtering out required cases is a failed run. The synthetic PDF journeys require a real worker step, notes-only generation, answer submission and a new client reading the session. These checks cannot establish hosted identity or ledger reconciliation.

### Partial generation and disputes

`GENERATION_BUDGET_SECONDS` defaults to 90. After the deadline, no further batch or repair starts. An in-flight provider call has its own transport timeout. The Quiz clients stop waiting after 120 seconds. Cancellation stops the client waiting and does not guarantee a refund. To continue, request only the remaining count with `exclude_questions` and the same notes, topic and settings. Confirm that earlier answers and marks survive an unavailable provider or a duplicate item. A new request can incur charges. Coach requires the complete requested set before creating a session.

After completion, a dispute excludes that answer from the score, weak-topic history and future packs. Verify on a second client after refreshing. Reverse the dispute and check the original grade. Previously created decks remain unchanged.

## Mobile, accounts and payments

| Issues | Implemented on this branch | Still required |
| --- | --- | --- |
| #40 #66 #68 #72 #88 #103 | Workspace-bound starts, isolated caches, shared refresh, startup retries, confirmed onboarding and browser logout across tabs | Exercise revoked and rotated credentials, repeated sign-in, offline expiry, late responses and cross-device history with Logto. |
| #51 #59 #67 #69 | Release-origin check, pinned lint dependencies, higher contrast buttons, a route error screen and sanitized diagnostic event | Supply real preview and production origins, sign builds, test assistive technology, test native crash collection and verify symbolication. |
| #55 #73 #75 #76 | Keychain receipt recovery, account and transaction matching, focus refresh, held credits, paging, closure warning and neutral pricing copy | Test termination both before and after the native receipt arrives. A pending transaction with no identifier needs support reconciliation before another purchase. Verify cancellation, delayed credit, duplicate webhook, refunds and concurrent equal purchases in both store sandboxes. |
| #61 #65 | Missing identity configuration stops account deletion. Public help separates hosted from self-hosted use. | Set SUPPORT_URL, PRIVACY_URL and TERMS_URL to reviewed HTTPS destinations. Verify support contact, retention and provider disclosures. Exercise partial deletion, durable retry and re-registration with a disposable identity. |

Test the same signed version on iOS and Android. Include a small display, large text, low storage and offline transitions. Attach build IDs and device OS versions to #51. A JavaScript export cannot validate store signing, native SDK configuration or entitlements.

### Cross-device recovery and isolation

1. Use two disposable accounts and a signed phone build. Start a two-question session in a browser. Resume it on the phone, submit one answer, clear the browser storage and sign back in. Check the same session ID and next question. Reverse the direction and compare results, feedback and weak topics.
2. Open two browser tabs. Log out in one tab during a streamed answer in the other. The other tab should lock and remove private drafts. Sign in as the second learner and check that the first session returns 404 and its history, credits and decks are absent.
3. On the phone, interrupt discovery and profile loading separately. Retry without deleting saved credentials. Verify that an expired token cannot open private data offline. Restore connectivity and verify that a revoked grant signs out. During another run, switch accounts before an offline read and a setup save finish.
4. Verify the purchase account and old cache are detached after revocation, deletion and logout. Include an upgrade from a login that used only a random namespace. New logins use the verified workspace and a new random namespace. A pending deletion must still allow access to the deletion retry.

Record build IDs, outcomes and redacted request IDs. Keep tokens, callback parameters and answers out of release evidence.

## Storage, recovery and operations

| Issues | Implemented on this branch | Still required |
| --- | --- | --- |
| #60 #62 #63 | All-or-none queue admission, lease checks at vector writes, successful file cleanup and hourly cleanup of expired terminal jobs and orphan files | Test interrupted requests, duplicate settlement, disk pressure and concurrent re-upload during a distributed purge. Monitor staged disk usage and cleanup errors. |
| #64 #74 #77 | Persistent profile mount, synthetic PostgreSQL restore drill, container recreation check and pgvector capability checks | Rehearse the coordinated restore below. Test existing volumes on an older extension and a rollback copy. |
| #70 #71 | Readiness probe, missing scrape alerts, bounded request labels and concurrent read regression | Verify authenticated scraping, alert routing and recovery. Run staging soak tests with real service dependencies, pool pressure and queue drain measurements. |
| #78 #79 | Web polling pauses when hidden or idle. The web build precedes API tests. Navigation caches the study shell separately from public pages. | Run the Chromium CI check and exercise installed PWA updates, expired sign-in and network recovery. |

Raw uploads are removed after successful processing. Failed files remain eligible for retry until cleanup. The default retry and terminal metadata window is seven days, controlled by JOB_RETENTION_DAYS. Active jobs are excluded. The sweep runs at worker startup and approximately hourly. Confirm the deployed value and check disk use after worker restarts.

### Hosted monitoring

Apply all three overlays in order. Supply an absolute METRICS_TOKEN_FILE containing a dedicated random printable token of at least 32 characters without whitespace, an INCIDENT_WEBHOOK_FILE containing a private HTTPS URL that accepts Alertmanager webhooks, and GRAFANA_ADMIN_PASSWORD. Keep secret files outside the checkout. Verify read permissions for each service user. Recreate the web and Prometheus containers together after rotating the credential. A Grafana password setting only initializes new volumes. Rotate existing credentials in the running service.

```sh
docker compose -f docker-compose.hosted.yml -f docker-compose.monitoring.yml -f docker-compose.alerts.yml config --quiet
```

Before enabling alerts in production, check web, billing and readiness targets in staging. Confirm a missing credential yields 401 and the scrape credential cannot read a profile. Interrupt the staging readiness probe for over two minutes. Check the alert reaches the designated on-call receiver and produces a resolved event after recovery. Record delivery times and the responder. Monitor the notification service independently because a failed route can also hide its own alert.

### Concurrent mobile checks

Run `python -m pytest -s tests/test_mobile_mixed_load.py` against disposable storage only. The PostgreSQL fixture clears the test schema. To exercise the paced variant on an isolated staging copy, set `MOBILE_SOAK_CYCLES=60` and allow about 20 minutes. The two-round smoke check runs eight synthetic accounts through profile, history and jobs reads plus manual deck creation, card insertion, list, read, removal and a final list. No model or payment calls are needed.

The proposed smoke limits are one second read p95, two seconds write p95, zero request failures and a metrics scrape under two million bytes. Stop on a five-second stall, cross-account result or pool error. Quarantine a failing candidate and keep the previous version in service. Measure CPU, memory, pool waits and queue drain separately during staging uploads and worker restarts. These measurements are still needed to set hosted capacity.

### File-backed flashcard recovery

An unreadable library returns HTTP 503. Pause edits, preserve the damaged file and check available storage and permissions. Restore a validated backup of that workspace's `decks.json` and confirm the expected deck and card counts before resuming writes. An empty replacement loses existing work.

### Repeatable local database checks

Use **only a disposable loopback instance** with pgvector, database creation privileges and a matching or newer PostgreSQL client. Set APP_TEST_DATABASE_URL in the test shell. The drill creates temporary databases, runs migrations, writes synthetic data, restores custom archives and verifies selected records, balances, open holds, duplicate receipt handling and vector reads. Its cleanup drops only the databases it created. The separate read test truncates the configured test tables. Run the TCP test on a POSIX runner.

```sh
python -m scripts.restore_drill
RUN_NETWORK_READS=1 python -m pytest -s tests/test_network_reads.py
```

### Restore drill for an isolated environment

1. Agree on recovery time and data loss targets. Record a common checkpoint, release SHA, schema revisions, extension version, object counts and ledger totals. Use synthetic profiles, notes, a queued upload, one completed purchase, one reservation and a closed account.
2. Pause incoming writes and payment processing at the staging boundary. Drain running workers or stop them with a recorded lease state. Retain events that arrive after the checkpoint for ordered reconciliation.
3. Take consistent database backups of app-db, billing-db and logto-db, plus jobs_data, usage_data including the billing outbox and any other file-backed stores. Include profiles_data for a file deployment. Preserve the original mount paths for queued jobs. Encrypt backups and verify checksums. Keep signing keys in the appropriate secret manager.
4. Restore into an empty, isolated network with separate credentials. Disable real notifications and external charges. Check migrations and the vector extension before enabling reads. If migration fails, return to the untouched snapshot and its matching release.
5. Verify identity-to-workspace mapping, an unrelated account boundary and closure records. Reconcile ledger balances and reservations against the checkpoint. Replay synthetic payment notifications twice and verify one credit. Resume the queue and confirm exactly one indexed copy, one settlement and cleanup.
6. Record elapsed time, unrecovered records, oldest pending job, discrepancies and corrective actions. Keep traffic paused if identity or payment state is inconsistent. Require an independent reviewer to sign off on the measured results.

The quality workflow now requires its own PostgreSQL service and runs the authenticated TCP rehearsal with 1, 4, 8 and 16 clients. For the local concurrency regression run tests/test_mobile_read_load.py with APP_TEST_DATABASE_URL pointing to a **disposable test database**. The fixture truncates test tables. The test runs eight in-process clients for 128 reads. Never point it at a live or shared database. A separate staging rehearsal should increase traffic in steps and stop on cross-account results, duplicate charges, sustained errors, pool exhaustion or a growing backlog. Agree on latency and error limits before that rehearsal.

## Interrupted session creation

Apply migration `005_coach_starts` before enabling the updated clients. A start request can include a random `start_key` of 16 to 80 letters, digits, underscores or hyphens. Reuse it only for the identical submitted settings. On a retry during generation the server returns 409. A later replay returns the current session, including any progress already saved. Changing settings requires a new key. Existing clients without a key retain the previous behavior.

Hosted starts use the authenticated workspace when matching the key and settings. An older client retrying its original learner ID can still find its existing record. Shared self-hosted deployments keep explicit learner IDs. A new start key requests new work even when the topic matches.

A workspace-scoped lease expires after ten minutes. The next start cleans expired leases. Only the current token can atomically publish a session and remove the lease. A retry after expiry may incur another provider call. The fake ledger test verifies one eligible settlement across failure, success and replay. A temporary hold can still block a replay before it reaches the route. Mobile stores a random start key under a digest of the login scope and settings before sending. The recovery entry contains no raw topic or filename. Unconfirmed attempts can be retried with the same settings in the same login. Two overlapping screens share the pending request. Unreadable recovery data blocks submission. A failed cleanup can replay a previously confirmed session. The browser keeps its key in memory only. Check recent sessions before retrying after a reload, a change of login or a storage failure.

On a signed device, interrupt the app after acceptance but before the response arrives. Relaunch with the same login and settings and verify the session ID, question index and settlement. Repeat with a different account and confirm no old session appears. The screen remount test uses simulated storage and does not establish survival after process death.

## Interrupted Coach grading

A submitted answer is claimed inside the session transaction. Inference runs after commit. The active claim suppresses expiry, corrections, exports, weak topics and early finish. A client seeing `pending` should refresh the session without submitting again. After four minutes without completion, or an explicit grading failure on a timed exam, `retry_grade` provides the saved answer and confidence to its owner. Retry that exact submission at the same index and revision. The original acceptance time determines the remaining exam budget. A replaced worker cannot publish a grade. Older clients should reopen the session after a conflict.

Billing can reserve a temporary hold for each POST. Failed or obsolete grades release their holds. Only the committed grade is eligible for settlement. Provider work can still incur costs after interruption. A crash between the session commit and billing settlement needs ledger reconciliation. Avoid mixed old and new Coach writers during rollout because older servers do not understand claims. Drain active requests first.

## Technical retrieval and grading gates

Run `python -m scripts.technical_retrieval` in a separate process with the intended embedding settings and a disposable loopback `APP_TEST_DATABASE_URL` that permits database creation. The script creates a temporary database, applies migrations, uploads a synthetic PDF and checks the seven expected first pages and three absent topics. It reports rank, recall at three, false matches and abstentions. A second PDF adds ambiguous terms and unrelated initials. Recheck all seven topics by short name and expanded name against the original file, page and sentence. A separate workspace must find no matches. The script fails on indexing errors, incorrect first results, unexpected matches or cross-workspace hits. The deterministic contract in `tests/test_pgvector_store.py` exercises the same reporting path with test vectors. Never treat that run as release-model evidence.

Coach in notes mode, Quiz and Cards accept an optional exact `source` from the indexed source list. Filtering occurs before the candidate limit. Names can group multiple uploads with the same label. A filename alone cannot identify a version. Semantic support for every citation and conflict handling still need independent review.

For #97, inject verbatim generation instructions as a question, answer, card and follow-up. New material must pass validation before publication. Exhausted repairs must leave no new session. A rejected probe must keep the original set and accepted grade. The guard checks normalized complete sentences of at least five words from the five generation tasks. Review short echoes, paraphrases and domain correctness separately.

The optional evaluation suite skips when no provider is available. In release mode the same preflight must fail when required aliases are missing, even when the provider lists no models. The Coach suite contains twelve paired grading cases and one explicit abstention per model.
