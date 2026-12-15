# Launch acceptance audit

**Hold public launch.** Evidence is scoped to [engineering candidate 55a8d5d](https://github.com/Markkimotho/Tayarishe/commit/55a8d5da9bec7ff344c1234f4d48e58be9be98b1). See the [25-area scorecard](scorecard.md) for the test environment, totals and model results. The tracker references are the open checklists on [#58](https://github.com/Markkimotho/Tayarishe/issues/58) and [#81](https://github.com/Markkimotho/Tayarishe/issues/81) as reviewed on 15 December 2026. No issue closure is implied.

Across 45 issues and 145 criteria, 52 are verified, 75 are partial, 17 are external, 1 is unverified and 0 are missing. The additional tables bring coverage to all 92 open issues, including the two trackers.

Each row follows the original checkbox order. **Verified** means the named local checks cover the stated behavior. **Partial** means an identified part remains unfinished. **Unverified** means code exists but full proof is absent. **Missing** means the required capability or test is absent. **External** requires a configured service, human reviewer or device. **Failing** records an observed failure. The evidence and next work below each heading apply to the whole issue. Test filenames refer to the application, billing, mobile or web suites. An implementation file alone is inspection evidence only.

## Repository reconciliation

The baseline was draft [PR #82](https://github.com/Markkimotho/Tayarishe/pull/82) at `bc05725`, 32 commits ahead of `079b370` on main with no commits behind. All 11 remote branches were fetched with tags. Main and the four unpublished changes on `feat/preparation-coach` stayed in place. Each row below has an empty tree diff for the local commit’s touched paths at the end of its corresponding upstream pair. Later work changed prompts and screens. There is no unique patch to reapply from these four commits.

| Local SHA | Behavior | Equivalent upstream commits |
| --- | --- | --- |
| `1189561` | Schema-constrained question batches and tests | `8205ac6`, `ff1bb2c` |
| `256ccaf` | Shared controls, accessible model details and typography | `4547be0`, `4aa2501` |
| `d329b3c` | Landing workspace preview and tests | `5529432`, `b8caa44` |
| `58c9786` | Selected question format schemas, study setup and browser coverage | `9995143`, `595a235` |

GitHub now reports #82 merged at branch head `35e5951`. Subsequent work went to `fix/launch-readiness` through normal fast-forward pushes. PR #102 subsequently merged. The tree on remote main at `0314c89` matched `e6177f9` before the identity fixes. No successor PR was open at review. The local main worktree remains at `079b370`, and `feat/preparation-coach` remains four commits ahead of its remote. Quality checks for the branch require manual dispatch while there is no open PR.

## Order for the remaining work

Use the first column to sequence changes that depend on each other. Independent checks can run in parallel. Verify each change on a disposable copy before using its output in the next group. A failed release check stays open even when the next group can proceed locally.

| Order | Open issues | Check before relying on this work |
| --- | --- | --- |
| 1. Session integrity | #39 #41 #42 #83 | Submit at the deadline and retry a lost response. Both clients must agree on a single result, with no early solution or duplicate settlement. |
| 2. Reproducible builds and recovery | #6 #59 #64 #74 #77 #84 #85 #86 #87 #89 #92 #98 #100 #104 #105 | Rebuild from lockfiles, inspect dependency findings and restore matching archives. Verify rollback before changing durable data. |
| 3. Identity and deletion | #1 #22 #27 #32 #40 #60 #61 #66 #68 #72 #88 #103 | Switch accounts during reads, writes and retries. Check stale completions, workspace isolation and deletion after restart. |
| 4. Ingestion and evidence | #3 #18 #35 #36 #37 #38 #47 #49 #52 #62 #63 | Upload mixed and rotated material. Check exact ownership and source support through generation, rejection, retry and cleanup. |
| 5. Model quality | #2 #4 #7 #8 #23 #28 #44 #45 #46 #93 #94 #96 #97 | Reject instruction echoes, verify answer keys and compare unseen correct, partial and incorrect answers before using scores for mastery. |
| 6. Revision and progress | #43 #53 #54 #56 #57 | Retain the original attempt, confirm targeted practice and measure improvement on new material across devices. |
| 7. Interaction and recovery | #9 #48 #50 #67 #69 #78 #79 #80 #90 #91 #95 #99 #101 | Verify offline cold starts, cancellation, focus, readability and frame times on signed devices and installed browsers. |
| 8. Payments and entitlements | #21 #25 #26 #30 #55 #73 #75 #76 | Use sandbox accounts. Reconcile holds, spend, refunds and replay by transaction and account before recommending another purchase. |
| 9. Operations and disclosures | #5 #10 #24 #29 #31 #65 #70 #71 | Confirm seller and domain, approved disclosures, support response, monitoring and delivery of a resolved incident. |
| 10. Release decision | #51 #58 #81 | Verify release configuration, repeat gates on one revision and collect independent device, model, billing and recovery evidence. |

## Learner journeys

| Journey | Local evidence | Remaining acceptance work |
| --- | --- | --- |
| A · Notes | Mixed jobs by filename, rejected invalid batches, explicit evidence mode, owner-scoped retrieval | Test handwritten scans, confirmation of extracted text, ambiguous filenames, interrupted admission and semantic support. |
| B · Interview | Scripted adaptive probes, late misconceptions and dimension validation. Local grading and probe generation failed | Compare paired reasoning, alternative methods and confident errors with independent marks per release model. |
| C · Review | Time presets, correction cards, recent attempts and pacing | Connect quiz misses to saved Coach history, expand aliases cautiously and measure transfer on fresh questions. |
| D · Interaction | Batched text, reader detachment, partial-answer recovery, serialized card decisions and embedded fonts | Compare signed phones and installed browsers under interruption, long input and assistive technology. |
| E · Identity | Chromium signed in through a local test issuer, resumed mobile API work after clearing storage and signed out across tabs. Expo refreshed twice against a rotating HTTP issuer. | Verify Logto redirects, revocation, offline restart and account switching on signed devices. |
| F · Closure | Workspace fences, retry stages and synthetic deletion | Verify real identity removal, interrupted cleanup, retention and accurate public disclosures. |
| G · Payments | PostgreSQL ledger and simulated transaction matching | Test two identical purchases, refunds, holds and process termination in Apple, Google, RevenueCat and Paddle sandboxes. |
| H · Operations | Disposable PostgreSQL migrations, archive and network reads | Rehearse coordinated rollback, backlog recovery, restore objectives, alert delivery and mixed traffic. |
| I · Distribution | CI and local build gates | Supply release configuration, device and build IDs, crash symbols, reviewer access, screenshots and store approvals. |

## Screen and motion review

Static review and component tests cannot measure a device frame budget. No signed builds, frame timings, memory traces or native accessibility recordings were available. Repeat a fixed long deck, streamed equation, keyboard and navigation sequence on a lower-spec Android phone and an iPhone. Capture refresh rate, input latency, dropped frames, memory and JS/UI stalls with reduced motion on and off.

| Surface | Observed implementation | Recheck on device |
| --- | --- | --- |
| Sign-in, splash and setup | Shared token refresh, editable setup draft, save error handling | Interrupt discovery, failed profile save, keyboard focus, large type and callback after logout. |
| Study and web chat | Per-mode mobile drafts, pending text flush, memoized answers and reader-controlled following | Switch while streaming code and math. Verify focus, older scroll position, error announcements and restart behavior. |
| Upload, Quiz and Coach | Indexed-file selector, explicit failure paths, written answers, server timers and resume | Try slow and empty generation, expired login, clock change, revisiting and force-quit after submit. |
| Cards and deck | Animated deck covers, uncached retry, scrollable answers, interrupted exit reset, serialized storage and a separate missed-card round | Reverse a swipe, double tap, rotate, background and repeat via buttons with screen readers. Check exactly one decision. |
| Account and payment | Pending purchases, history, balance and closure confirmation | Test stale, reserved and unknown amounts, account changes and support handoff using sandbox receipts. |
| Shared navigation and feedback | Accessible controls, reduced-motion branches and loading indicators | Verify safe areas, focus order, contrast, keyboard traversal, error boundaries, back navigation and recovery at large text. |

## Study tracker

### [#35](https://github.com/Markkimotho/Tayarishe/issues/35) Restore answer controls for written and true/false Coach questions on mobile

`coach.test.tsx`, `test_coach.py`

Type dispatch covers written, boolean and MCQ. Exercise malformed and mixed API fixtures on both signed apps.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Render by type. Written questions get a multiline field, booleans explicit True/False, MCQs four choices. |
| 2 | Partial | Handle malformed payloads with a recoverable error. |
| 3 | External | Use backend-produced fixtures in CI and complete an interview plus a mixed exam on both platforms. |

### [#36](https://github.com/Markkimotho/Tayarishe/issues/36) Make notes-only practice explicit and prevent silent fallback when retrieval fails

`test_coach.py`, `test_study_evidence.py`, `coach.test.tsx`

An explicit notes request cannot fall back. Distinguish all preflight failures and label every review surface.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Offer notes-only and clearly labelled general practice. Never silently downgrade notes-only. |
| 2 | Partial | Differentiate unavailable, indexing and no-match with usable next actions before generation. |
| 3 | Partial | Display the actual evidence mode during practice and review. Test all three paths including no generation on a blocked run. |

### [#37](https://github.com/Markkimotho/Tayarishe/issues/37) Stop reporting empty quizzes and empty generated decks as successful practice

`test_flashcards.py`, `test_api.py`, `quiz.test.tsx`, `cards.test.tsx`

Generation guards protect saved decks. Mobile Quiz filters unusable options, retains a prior usable set and discloses short batches. Complete the per-cause API, recovery, telemetry and both client matrices.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Return distinct structured outcomes for missing evidence, invalid output and provider failure. |
| 2 | Verified | Never persist an empty AI deck. Preserve deliberate manual empty-deck creation. |
| 3 | Partial | Show upload, narrow-topic or retry actions. Preserve existing work and distinguish failed requests in metrics. |
| 4 | Partial | Test both endpoints and both screens for empty and valid responses. |

### [#38](https://github.com/Markkimotho/Tayarishe/issues/38) Track uploaded notes through indexing before offering practice

`test_jobs.py`, `study.test.tsx`, `KnowledgeBasePanel.test.tsx`

Workspace jobs reappear by ID and filename. Zero new chunks is inconclusive. Test interrupted uploads, durable pagination and one-tap practice from a file.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Persist job IDs per workspace and reconcile after restart. Display queued, processing, ready, empty and failed states. |
| 2 | Partial | Confirm usable indexed content before saying ready. Handle credit failures and unreadable scans with specific recovery. |
| 3 | Partial | Allow starting a quiz, deck or Coach session from the ready file. Test delayed jobs and retry without duplicate uploads. |

### [#39](https://github.com/Markkimotho/Tayarishe/issues/39) Recover interrupted Coach sessions and reconcile submissions after a lost response

`test_coach.py`, `coach.test.tsx`, `Coach.test.tsx`

Pending grades reconcile and drafts follow question identity. Mobile saves the start key before sending and reuses it after remount with the same settings and login. Tests cover storage failure, login changes, overlap and replay. Web keeps the key in memory. Verify discard, signed-device termination, browser reload and total generation timeouts.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Offer resume, save and exit, and explicit discard. Restore the correct draft per learner, session and index. |
| 2 | Verified | On timeout or conflict fetch authoritative state and never apply an old answer to the next question. |
| 3 | Partial | Use idempotent start and submit operations so duplicate requests cannot trigger duplicate paid work. Test lost responses and concurrent taps. |
| 4 | Partial | Show a bounded wait and retry path for slow generation and grading. |

### [#40](https://github.com/Markkimotho/Tayarishe/issues/40) Isolate offline study data across expired sessions and account changes

`session.test.ts`, `cache.test.ts`, `use-session.test.tsx`, `purchases.test.ts`

New logins bind the cache to the verified workspace and a fresh login ID. Existing keychain UUIDs remain isolated until the next login. Tests cover account changes during offline reads and cleanup, startup revocation, purchase detachment and retry after an outage. Verify upgrades, failed keychain deletion and real store identity on a shared phone.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Namespace persisted data by stable account/workspace and check ownership before fallback. |
| 2 | Partial | Ensure expiry, deletion, sign-out and account changes detach the previous cache and purchase identity. Ignore stale completions. |
| 3 | Partial | Test shared-device transitions and offline startup. Distinguish transient refresh outages from revoked sessions so a network loss does not unnecessarily erase access. |

### [#41](https://github.com/Markkimotho/Tayarishe/issues/41) Fix timed exam results that recommend harder questions after 0/5

`test_coach.py`, `Coach.test.tsx`

Five timed question sets cover zero attempts, one perfect answer, five misses, partial coverage and a complete strong result. A separate multi-topic regression checks the distinction between a low overall mark and a misconception. Web and mobile show zero attempts separately from five mistakes.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Show attempted, missed, unanswered and timed-out separately. Keep unanswered at zero overall. |
| 2 | Verified | Distinguish insufficient evidence and pacing from concept failure. Require adequate coverage for a harder recommendation. |
| 3 | Verified | Test 0/5, 1/5 perfect, all incorrect, partial by topic, and complete strong sessions. |

### [#42](https://github.com/Markkimotho/Tayarishe/issues/42) Make mobile Exam mode a timed assessment with deferred marking

`test_coach.py`, `test_session_stores.py`, `coach.test.tsx`

The server owns the deadline. Both clients support skip, revisit and confirmed finish. Web draft answers follow the skipped question key. Vary phone clocks, connectivity, backgrounding and termination on signed builds.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Unverified | Let learners choose length, format, difficulty and time. Show authoritative time remaining after backgrounding. |
| 2 | Verified | Separate immediate practice feedback from simulated exams. Hide references, scores and hints until completion in assessment mode. |
| 3 | Verified | Persist timely submissions without charging grading latency to the next question. Support skip, revisit and finish. |
| 4 | Partial | Test expiry during grading, reconnect, background and final results including unanswered questions. |

### [#43](https://github.com/Markkimotho/Tayarishe/issues/43) Make weak-area drills topic-specific and close the review loop on mobile

`test_coach.py`, `coach.test.tsx`

Review matches explicit course aliases and keeps five recent marks per concept. Selecting a source filters by the citation on each item, including timed omissions. Mobile retries missed quiz rows locally, preserving the first score and daily goal. Both clients let the learner choose a recent weakness across subjects or start a short recap from one missed answer. Recaps keep the cited file and require deliberate confirmation. Confidence is shown or marked unknown. Persist Quiz misses for cross-session review and test improvement on new questions.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Scope weaknesses to the selected topic, source or session. Allow an explicit cross-subject review. |
| 2 | Verified | Expose confidence or mark it unknown. Show question, submitted response, reference, feedback, missed concepts and topic breakdown after completion. |
| 3 | Partial | Launch a targeted retry or flashcard from a mistake. Incorporate quiz misses and show improvement on fresh questions. |
| 4 | Verified | Test unrelated courses, stale misses, alternate topic labels and zero history. |

### [#44](https://github.com/Markkimotho/Tayarishe/issues/44) Make interview follow-ups respond to reasoning across multiple turns

`test_coach.py`, `test_rubric.py`

Both clients separate planned questions from probes. Probe validation, provider or safety failures leave the validated grade intact and explain why the original question remains. Synthetic concurrency, storage and backpressure cases exercise later turns. Real grading on the development model still fails. See the scorecard for the live run.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Define a bounded interview plan and follow-up budget. Choose probes using the latest answer and prior evidence, including late misconceptions. |
| 2 | Verified | Show stable progress and explain fallback when a probe fails. Preserve the submitted answer. |
| 3 | Verified | Give a final reasoning, accuracy and clarity breakdown with example improvements. |
| 4 | Verified | Add scripted cases on concurrency versus parallelism, memory per worker, storage bottlenecks and backpressure. Verify behavior beyond turn one. |

### [#45](https://github.com/Markkimotho/Tayarishe/issues/45) Require defensible answer keys and calibrated feedback before counting mastery

`test_rubric.py`, `test_coach.py`, `test_quiz.py`

Both clients show rubric marks and allow a learner to dispute or restore a submitted answer. A dispute removes the item from progress, weak topics and future correction materials. Existing decks remain unchanged. Distractors show the selected and expected text and the supplied rationale. Individual misconception diagnosis and human calibration remain open.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Reject empty or normalized duplicate choices and require a usable rationale. Repair or abstain on ambiguous or unsupported keys. |
| 2 | Partial | Require scored dimensions for rubric modes, with explicit criteria and actionable feedback. Separate ungradable from incorrect. |
| 3 | Partial | Explain the misconception behind a distractor instead of storing a letter as a concept. Support flagging a disputed question and excluding invalid items from progress. |
| 4 | External | Benchmark correct alternatives, wrong units, partial methods and confidently incorrect answers against human-marked examples. |

### [#46](https://github.com/Markkimotho/Tayarishe/issues/46) Test the actual hosted Coach journey and fail releases when evaluations silently skip

`test_quality_gate.py`, `test_smoke_gateway.py`, `test_coach_eval.py`

The release run now checks all 20 cases per alias and fails a filtered run even when the one selected case passes. The API journeys use a synthetic PDF and disposable local storage. Hosted identity, gateway costs, independent answer judgments, scanned notes and signed-device journeys remain open.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Resolve one explicit alias list for hosted tests. Fail a release run on zero executed cases, missing required modes or unknown providers. |
| 2 | Partial | Exercise upload to retrieval, generation, answer, feedback, adaptive next turn, finish and resume with API-derived mobile fixtures. |
| 3 | Partial | Include exam calculations, interview reasoning, unsupported topics, scanned notes and malformed output. Measure answer-key correctness, evidence support, partial-credit agreement, completion rate, latency and credits per completed session. |
| 4 | External | Record model, prompt version, dataset, thresholds, skips and per-mode results. Keep deterministic contract checks on PRs and gate promotion on real-provider evidence. |

### [#47](https://github.com/Markkimotho/Tayarishe/issues/47) Fix retrieval blind spots for short technical topics and prevent weak matches

`test_study_evidence.py`, `test_pgvector_store.py`

The initials on a competing class list displaced the AI lesson. Filtering explicit initials restored the correct file and page for seven short queries and seven expanded names. A second workspace retrieved no passages. Expand contradictory documents, OCR and distractor pairs on the release alias across all three generators.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Preserve meaningful short terms, symbols and curated aliases without letting common short words match everything. |
| 2 | Partial | Evaluate topic relevance with positives and hard negatives, including Go versus go, C versus C++, and AI versus machine learning. |
| 3 | Partial | Verify Coach, Quiz and Cards use the same tested policy and distinguish no evidence from infrastructure failure. |

### [#48](https://github.com/Markkimotho/Tayarishe/issues/48) Keep mobile drawing questions answerable and preserve maths and code formatting

`test_coach.py`, `coach.test.tsx`, `test_drawings.py`

Mobile requests text-compatible questions. Challenge every adaptation with visual prompts and verify accessible narrow-screen layouts.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Negotiate supported answer types. Replace unsupported visual tasks with equivalent text questions before the session starts or provide an explicit supported handoff. |
| 2 | Partial | Never penalize an unsupported task. Cover generated, adapted and follow-up questions. |
| 3 | External | Verify math, code indentation, long options and feedback on narrow screens with large text and screen readers. |

### [#49](https://github.com/Markkimotho/Tayarishe/issues/49) Bind each question and flashcard to verifiable passages from selected notes

`test_pgvector_store.py`, `test_study_evidence.py`, `coach.test.tsx`

Web and mobile restrict generation by source before retrieval. Indexed excerpts carry chunk identity, offsets and a content digest. Ambiguous quotes fail, and invalid batches get one repair. Legacy citations may lack offsets. Same-name uploads, deletion, conflicting passages and independent entailment checks remain open.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Choose files or chapters for practice. Preserve source IDs, pages and chunk spans actually sent to generation. |
| 2 | Partial | Validate evidence IDs and support for each reference. Flag missing or conflicting support instead of giving a confident grade. |
| 3 | Partial | Make evidence accessible in mobile review, quizzes, cards and notes chat. Respect deleted sources. |
| 4 | Partial | Test multi-file collisions, context truncation and contradictory notes. |

### [#50](https://github.com/Markkimotho/Tayarishe/issues/50) Keep streamed replies attached to the right conversation and detect incomplete answers

`study.test.tsx`, `api.test.ts`, `stream.test.ts`, `useStreamingChat.test.tsx`

Mobile flushes on switch. Web and mobile label interrupted, stopped and failed replies. Editing restores the original prompt without resending it. Chromium at 320 and 1280 pixels exercised early EOF, restored prompts and distinct new conversation IDs in all three modes. Cold process recovery remains a separate device check.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Scope messages and drafts by thread and request. Abort or isolate stale work during navigation and expose a deliberate new-thread action. |
| 2 | Verified | Distinguish completed, interrupted, cancelled and failed responses. Retain partial text with retry and keep the user prompt. |
| 3 | Verified | Test midstream switching, clean early EOF, error followed by done, fragmented frames and abort. Do not suppress callback faults as JSON parse errors. |

### [#51](https://github.com/Markkimotho/Tayarishe/issues/51) Block mobile release builds with placeholder endpoints and require device smoke evidence

`test_launch_config.py`, `check-export.cjs`

Build guards and bundle checks exist. Supply real API origin and public keys. Install signed candidates and run both platform journeys.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Fail preview and production builds with unresolved placeholders, localhost or a missing or incorrect environment. Keep local simulator profiles working. |
| 2 | External | Verify API readiness, native login callback and token renewal, upload, streaming, quiz, written interview, resume, offline cards and sign-out in signed iOS and Android builds. |
| 3 | External | Exercise slow networks, backgrounding, keyboard and large text. Attach build IDs, backend revision, device versions, evidence and pass/fail results. |

### [#52](https://github.com/Markkimotho/Tayarishe/issues/52) Align phone photo selection with supported formats and verify extraction quality

`upload.ts`, `test_ingestion_safety.py`, `test_ingestion_extra.py`

Phone JPEG orientation is applied before OCR. Real Tesseract 5.5.2 read the formula in three orientations. A second pass found the boxed labels. The mobile preview separates those unindexed guesses from the first indexed excerpt. Test handwriting, complex mathematics, full-page review and withholding uncertain primary OCR.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Preflight format and size. Convert supported phone formats safely or explain how to resubmit before uploading. |
| 2 | Partial | Offer camera or photo selection and orientation correction. Show a reviewable extraction preview with retry for empty or unreadable text. |
| 3 | Partial | Add representative OCR fixtures for formulas, diagrams and rotated pages. Keep uncertain material out of automatic grading until reviewed. |

### [#53](https://github.com/Markkimotho/Tayarishe/issues/53) Make daily goals and flashcard mastery reflect completed learning

`streak.test.ts`, `mastery.test.ts`, `study.test.tsx`

Quiz retries no longer double count study and the first score stays visible. Rapid actions are serialized. Test midnight, restarts, network recovery and delayed recall scheduling.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Record completed activities once, excluding failed and cancelled calls. Refresh on focus and day changes. |
| 2 | Partial | Distinguish self-rated familiarity from delayed recall. Resurface missed cards and show due reviews. |
| 3 | Partial | Test app restarts, rapid actions, timezone boundaries, duplicate completions and subsequent wrong answers. |

### [#54](https://github.com/Markkimotho/Tayarishe/issues/54) Make offline revision predictable for newly generated flashcards

`cache.test.ts`, `cards.test.tsx`, `mastery.test.ts`

Failed cache writes retain fresh data with an availability warning. Exercise partial downloads, cold starts, removals and visible cache age.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Cache the returned deck with account ownership, or offer explicit download. Label available offline, outdated and not downloaded states. |
| 2 | Verified | A cache write failure must preserve fresh network data and explain offline availability. |
| 3 | Partial | Test first open in airplane mode, partial download, refresh, delete and account changes. |

### [#55](https://github.com/Markkimotho/Tayarishe/issues/55) Reconcile mobile store purchases before telling learners to pay again

`purchases.test.ts`, `account.test.tsx`, `test_billing_wiring.py`

A saved transaction is reconciled even when store products or account history fail. Pending receipts prevent repeat charges. Test unknown receipts and exact settlement against both stores with real product IDs.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Separate cancellation, pending, confirmed, declined and unknown states. Avoid unverified charge claims or encouraging another payment when settlement is unknown. |
| 2 | Partial | Reconcile the exact transaction with account history after restart. Give a durable support or refresh path for delayed settlement. |
| 3 | External | Record sandbox evidence on iOS and Android for exactly-once credit, account switching, duplicate and refund behavior. Validate the configured pack IDs and public SDK keys. |

### [#56](https://github.com/Markkimotho/Tayarishe/issues/56) Bound time and credit cost to the first usable question and disclose partial sets

`test_generation_batches.py`, `test_billing_wiring.py`

Quiz continuation on both clients requests the missing count with earlier questions excluded. Generation stops starting batches and repairs after the budget expires. The current provider call can still finish. Test alias-specific latency, duplicate charges, disconnects and balance exhaustion. Deck continuation and provider-side cancellation remain open.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | External | Define and measure time to first usable question, full completion and cost per usable item for each supported alias on representative phone connections. |
| 2 | Partial | Provide cancellable progress and a bounded session-wide timeout. Retain validated work where possible and avoid charging duplicate retries. |
| 3 | Partial | Show delivered versus requested counts, explain partial sets, and offer continuation without repeating questions. Distinguish partial success in telemetry. |
| 4 | Partial | Test slow providers, late invalid batches, retry and insufficient balance before and during practice. |

### [#57](https://github.com/Markkimotho/Tayarishe/issues/57) Offer a time-boxed revision plan for learners studying at the last minute

`test_coach.py`, `suggestions.test.ts`

A 5, 10 or 20 minute diagnostic reserves one fifth for correction. The server retains timing across resume and excludes generation and grading. Active advice uses remaining time and mean response duration only. After completion the app prioritizes confident misses and distinguishes partial coverage and untouched topics. Test syllabus coverage and unseen transfer.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Let learners give a time budget, study objective and selected material. Offer a quick diagnostic and reserve time for review. |
| 2 | Partial | Adapt the plan to remaining time, question duration and performance. Show coverage, unfinished objectives and uncertain evidence separately. |
| 3 | Partial | Finish with a short correction set and saved follow-up cards. Avoid readiness claims from a tiny sample. |
| 4 | Verified | Test a first visit and a returning learner across short and longer sessions, including a slow generation path. |

## Operations tracker

### [#59](https://github.com/Markkimotho/Tayarishe/issues/59) Make mobile lint reproducible and resolve the baseline errors

`npm ci`, `npm run lint`, `quality.yml`

Clean lint, generated assets and CI step checked. Repeat after dependency changes.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Commit compatible lint dependencies, lockfile and reviewed configuration. No install or configuration mutation on lint. |
| 2 | Verified | Review the two effect-related findings, test variable mutation and mock component display name. Fix the errors and triage warnings. |
| 3 | Verified | Run lint in the mobile CI job alongside Jest and typecheck. Verify clean checkout remains unchanged. |

### [#60](https://github.com/Markkimotho/Tayarishe/issues/60) Prevent cleared notes and deleted accounts from being repopulated by ingestion workers

`test_jobs_store.py`, `test_account_deletion.py`

Run tokens guard publication on both stores. Closure fencing also rejects late profile, usage, study and ingestion writes. Reconcile settlement on interruption and test clearing under sustained ingestion.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Invalidate prior work on clear or delete, including already claimed jobs. Verify the workspace generation and lease at the write boundary. |
| 2 | Partial | Protect a later upload from an older worker and avoid duplicate settlement on retries. |
| 3 | Verified | Add deterministic concurrent tests for pending, running, retried and fresh jobs across both storage backends. |

### [#61](https://github.com/Markkimotho/Tayarishe/issues/61) Make account deletion match the mobile promise when identity removal is unavailable

`test_account_deletion.py`, `test_account_deletion_pg.py`

Preflight, durable fencing and retry pass. An admitted request cannot recreate rate-limit rows after deletion. Verify re-registration and identity removal in a disposable hosted tenant.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Validate required deletion capability before irreversible changes for hosted accounts. Never report completion while the identity remains active. |
| 2 | Verified | Represent pending and partially completed deletion durably with idempotent retry and clear status. Document retained records. |
| 3 | External | Test missing integration, missing subject, temporary outage, successful retry, and re-registration on both clients. |

### [#62](https://github.com/Markkimotho/Tayarishe/issues/62) Clean up staged uploads and enforce a bounded retention policy for background jobs

`test_jobs_store.py`, `test_jobs.py`

Injected partial writes and exhausted space return HTTP 507 and clean up staged files. Retry admission now respects capacity. Staging bytes and cleanup failures are observable. Exercise restart, metadata retention and ageing on monitored infrastructure.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Document which originals must persist and for how long. Remove terminal files no longer needed while protecting active leases and valid retries. |
| 2 | Partial | Add idempotent cleanup for abandoned files and old job metadata, with disk usage, backlog and cleanup failure monitoring. |
| 3 | Partial | Test restart, partial writes, clear, purge, low disk and another learner's unaffected files. |

### [#63](https://github.com/Markkimotho/Tayarishe/issues/63) Return accurate per-file outcomes for mixed upload batches

`test_jobs.py`, `test_jobs_store.py`, `KnowledgeBasePanel.test.tsx`

An invalid file rejects the batch with its filename. A lost response gets one retry with the same key. The queue serializes capacity and replay checks. Tests cover disk failure, capacity, invalid final files and dropped responses. Verify billed retries on staging and recovery after process death. A newly selected batch receives a new key.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Choose atomic admission or explicit per-file accepted and rejected results with job IDs. Preserve accepted work across network retries without duplicate charges. |
| 2 | Partial | Display file-level errors and retry only rejected files. Reserve capacity consistently under concurrent uploads. |
| 3 | Verified | Test invalid last file, insufficient slots, disk failure and interrupted response. |

### [#64](https://github.com/Markkimotho/Tayarishe/issues/64) Rehearse a coordinated hosted restore including queued uploads and payment reconciliation

`test_backup.py`, `restore_drill.py`

Local databases and file fixtures restored separately. Agree recovery objectives and rehearse identity, file and transaction reconciliation together on a schedule.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Define recovery time and acceptable data loss. Document consistent snapshots or a queue drain with matching files, versions and migration state. |
| 2 | Partial | Test restore of app, billing, identity and files together. Reconcile reservations, deleted accounts, later transactions and webhook replay without duplicate credits. |
| 3 | External | Automate a recurring isolated drill and record elapsed recovery, counts, failures and restoration sign-off. |

### [#65](https://github.com/Markkimotho/Tayarishe/issues/65) Publish accurate hosted data-use, account help and purchase support information

`test_public_site.py`, `test_launch_config.py`

Public help exists. Obtain approved disclosure text, retention and support details. Test signed-out links and a staffed ticket.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Provide stable public links for hosted privacy, terms, support, deletion assistance and purchase help. Keep self-hosted guidance separate. |
| 2 | Partial | Document actual service providers, retention, account closure and support escalation after confirming operational details with the owner. |
| 3 | External | Expose the links before sign-in and from Account. Test without a session and include access after deletion and missing credits. Reconcile store disclosures with the shipped builds. |

### [#66](https://github.com/Markkimotho/Tayarishe/issues/66) Serialize native session refresh and ignore stale authentication completions

`session.test.ts`, `rotation.test.ts`, `api.test.ts`

Three simultaneous API calls used a single rotating refresh credential across two successive expiries. Expo sent both token requests to a single-use loopback HTTP issuer. Discovery, resource responses and SecureStore were simulated. Production Logto remains a release check.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Use one in-flight refresh per active account, share its result and clear it on completion. |
| 2 | Verified | A stale response cannot erase or restore another session. Verify ordering across logout, account change, transient outage and expiry. |
| 3 | Verified | Run the regression with simultaneous profile, balance and deck requests, including a rotating test issuer. |

### [#67](https://github.com/Markkimotho/Tayarishe/issues/67) Restore readable native button contrast across themes and learner accents

`contrast.test.ts`, `mobile/src/components/ui.tsx`

The active primary gradient passes the proposed 4.5 to 1 text target across all four accents in both themes. Check disabled and pressed states, narrow screens and assistive technologies.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Use a foreground or gradient that meets the proposed 4.5:1 normal-text target throughout active label areas. |
| 2 | Partial | Automate contrast tests for each theme, accent and state. Check focus, errors and non-color indicators. |
| 3 | External | Verify large text, screen-reader labeling and high contrast on both platforms with a narrow device. |

### [#68](https://github.com/Markkimotho/Tayarishe/issues/68) Prevent indefinite splash screens and preserve onboarding when saving fails

`setup.test.tsx`, `use-profile.test.tsx`, `use-session.test.tsx`, `profile.test.tsx`, `AccessGateOidc.test.tsx`

Both clients wait for confirmed saves. Tests cover timed-out discovery, cached launch, incomplete setup, retry, conflicting saves and logout during a save. Chromium retained appearance and study preferences after an injected 503 and retry. Check background suspension and process termination during setup on signed devices.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Bound startup waits and provide a visible retry or appropriate offline path. Handle discovery and profile failures independently. |
| 2 | Verified | Keep the setup draft, show a retryable error and navigate after acknowledgement. Avoid duplicate saves from Skip and Finish. |
| 3 | Partial | Test first launch, cached launch, timeout, failed save, backgrounding and logout while saving. |

### [#69](https://github.com/Markkimotho/Tayarishe/issues/69) Detect native crashes and provide a recoverable error state before public rollout

`App.routes.test.tsx`, `mobile/src/app`

Each main tab and the deck route can retry or navigate away without sending text, paths or stack traces to diagnostics. Verify unsaved work, symbolication, crash and hang reports, alert delivery and rollback on signed builds.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Give recoverable screen failures a safe retry and home path. Preserve recoverable local work where appropriate. |
| 2 | External | Verify symbolicated iOS and Android crash, startup and hang reporting with build identifiers. Use platform reporting or a reviewed reporting provider. |
| 3 | External | Test that no learner text, documents, identities or tokens enter reports. Define alert ownership, staged rollout stop conditions and a tested rollback path. |

### [#70](https://github.com/Markkimotho/Tayarishe/issues/70) Monitor actual hosted readiness and keep app outages visible during dependency failures

`test_monitoring_config.py`, `test_diagnostics.py`

Access and metric configuration tested. Run dependency probes and attach actual firing, delivery and resolution times.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Probe the real readiness endpoint and separately monitor the availability of login, authenticated reads, job progress and billing. Document degraded paths versus full outages. |
| 2 | Partial | Alert on absent web scrapes and sustained unavailable dependencies with accurate hosted labels. Verify recovery and avoid treating gateway failure as a need to restart healthy processes. |
| 3 | External | Test alert routing for app outage and stale worker and attach operator recovery steps. Use synthetic accounts and no learner content. |

### [#71](https://github.com/Markkimotho/Tayarishe/issues/71) Bound monitoring series growth and test service capacity under concurrent mobile traffic

`test_mobile_read_load.py`, `test_network_reads.py`

A mixed eight-account regression covers reads and manual deck writes with latency, error, metrics size and database pool checks. See the launch runbook for the paced variant. Staging capacity, memory, worker loss, upload backlog and recovery remain unverified.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Remove per-user dimensions from general purpose metrics. Retain bounded diagnostics and sampled correlation where needed. |
| 2 | Partial | Define expected concurrent users, p95 response times, error budgets and queue drain targets. Check pool pressure, CPU, memory and metrics size. |
| 3 | External | Commit a reproducible staging load and soak scenario with abort limits. Record baseline, bottleneck and rollback criteria without production traffic. |

### [#72](https://github.com/Markkimotho/Tayarishe/issues/72) Keep hosted study history consistent across devices and browser resets

`test_cross_device.py`, `test_session_stores.py`, `test_auth_oidc.py`, `Coach.test.tsx`, `coach.test.tsx`

Hosting uses the verified workspace for starts, history and replay. Older sessions remain available by ID within that workspace. Signed test tokens covered both directions, weak topics, scores and a second account. Chromium resumed a mobile API session after clearing browser storage. Repeat with signed apps and hosted Logto.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Use one durable server-side identity for single-user hosted workspaces. Preserve explicit learner separation for genuinely shared self-hosted workspaces. |
| 2 | Verified | Migrate or safely associate existing records and prove account boundaries are retained. |
| 3 | Verified | Test cross-device resume, cleared browser storage and consistent review history with real API payloads. |

### [#73](https://github.com/Markkimotho/Tayarishe/issues/73) Show an accurate credit balance and complete history after app use and network failures

`account.test.tsx`, `test_billing_web.py`

Both clients isolate history and balance failures and preserve stale data. Ledger filtering precedes pagination, with bounded lookahead during mixed-version deployment. Test store restart and two-device spend visibility.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Refresh when the tab resumes, provide manual retry and handle balance, products and history independently. Show stale, failed, empty and loading as distinct states. |
| 2 | Partial | Implement cursor pagination, including internally filtered pages, with stable ordering and no duplicates. |
| 3 | Partial | Cover spend, refund, reconnect, other-device changes and page boundaries using synthetic ledger data. |

### [#74](https://github.com/Markkimotho/Tayarishe/issues/74) Persist self-hosted profiles on the read-only Compose deployment

`test_hosted_compose.py`, `test_backup.py`, `container_smoke.py`, `test_profile_pg.py`

Profile path, backup and PostgreSQL exercised. Recheck recreation on every image change.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Mount writable profile storage with the runtime user's permissions and preserve read-only root settings. |
| 2 | Verified | Include it in local backup, restore, upgrade and deletion tests and document the location. |
| 3 | Verified | Add a container smoke test covering profile save and reload after recreation. Confirm the separate hosted PostgreSQL path stays unchanged. |

### [#75](https://github.com/Markkimotho/Tayarishe/issues/75) Warn consistently about remaining credits during account closure

`account.test.tsx`, `Account.test.tsx`

Both clients refresh balances for closure, show fractional holds and disclose unavailable amounts. Test delayed provider settlement, offline transitions and sign-out on signed clients.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Always explain the effect on remaining purchased credits. Present an up-to-date balance and outstanding holds when available, and state clearly when amounts cannot be verified. |
| 2 | Partial | Handle pending payments and stale balances without silently showing zero or making closure inaccessible. Preserve an explicit informed confirmation. |
| 3 | Partial | Verify zero, positive, reserved, failed fetch, delayed settlement and offline states on both clients. |

### [#76](https://github.com/Markkimotho/Tayarishe/issues/76) Check account and subscription-free billing claims against release configuration

`test_public_site.py`, `AccessGateOidc.test.tsx`, `billing.test.tsx`

Removed unconditional web sign-in reward. Check every estimate and public claim against actual self-hosted and hosted configuration.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Render claims from deployment capabilities and current pricing, or provide neutral copy when configuration is unavailable. |
| 2 | Partial | Separate local installation and hosted purchase entry points. Explain eligibility and estimate assumptions before use. |
| 3 | Partial | Test the public and authenticated copy against both deployment modes. Verify selected packs, user-visible estimates and error states. |

### [#77](https://github.com/Markkimotho/Tayarishe/issues/77) Detect incompatible pgvector installations before reporting hosted readiness

`migrate_db.py`, `test_app_db.py`, `test_pgvector_store.py`

Readiness checks both catalog version and loaded iterative-search capability. The local PostgreSQL 16.10 drill rejected pgvector 0.6.2, exercised the upgrade to 0.8.7, queried vectors and verified the rollback copy. Rehearse the actual hosted volume separately.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Detect the required extension capabilities during startup or migration and return an explicit actionable incompatibility error before serving affected traffic. |
| 2 | Verified | Include a non-destructive capability check in readiness. Document a tested extension upgrade and rollback procedure for restored volumes. |
| 3 | Verified | Test a clean pinned database, an older initialized volume and the upgrade path. Avoid automatic destructive changes. |

### [#78](https://github.com/Markkimotho/Tayarishe/issues/78) Stop idle browser tabs from polling the entire knowledge base every five seconds

`KnowledgeBasePanel.test.tsx`, `KnowledgeBaseContext.tsx`

One coalesced refresh makes three HTTP requests. After initial load the visible active interval is five seconds, idle discovery takes two minutes and hidden or offline timers issue zero calls. Fake-clock tests cover transitions, retry and stale responses after a clear. Confirm propagation across physical devices.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Poll quickly only while work is active. Stop or back off on hidden, idle or offline tabs and refresh on focus or relevant changes. |
| 2 | Verified | Coalesce concurrent refreshes and reject stale completions. Preserve useful data while indicating delayed updates. |
| 3 | Partial | Add fake-clock tests and record idle and active request counts. Verify new notes from another device become discoverable. |

### [#79](https://github.com/Markkimotho/Tayarishe/issues/79) Execute built web application smoke tests in CI and test offline navigation

`test_spa_serving.py`, `pwa.test.ts`, `check_offline.py`

Built SPA, cold reopen, visible retry, reconnect and private API exclusion checked. Chromium verifies failed updates with a missing script and a wrong MIME type before accepting a valid replacement. Verify installed upgrades and sign-out on physical devices.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Verified | Run built-app HTTP and browser checks in CI after the production build, with no silent skips for missing artifacts. |
| 2 | Partial | Use distinct cache keys for the application shell and landing page. Render an explicit offline state for network-dependent actions without caching sensitive responses. |
| 3 | Partial | Test direct routes, first visit, offline reopen, upgrade, missing assets, reconnect and sign-out. Preserve private data boundaries. |

### [#80](https://github.com/Markkimotho/Tayarishe/issues/80) Bundle missing KaTeX fonts for native Study answers and verify offline rendering

`prepare-math.cjs`, `check-export.cjs`

20 embedded font faces checked in both exports. check-math.mjs exercises the real Markdown plugins. Inspect signed offline glyphs, theme and scaling screenshots and confirm attribution.

| # | State | Acceptance criterion |
| --- | --- | --- |
| 1 | Partial | Package every required font in a form the embedded mobile renderer resolves offline. Verify glyphs and layout with screenshots on both platforms. |
| 2 | Partial | Fail CI on unresolved local stylesheet assets in the final export. Cover both production themes and text scaling. |
| 3 | External | Document the chosen font distribution and retain attribution. Confirm the fix with a clean export and a signed-device smoke run. |

## Additional findings

| Issue | State and evidence | Next check |
| --- | --- | --- |
| [#83](https://github.com/Markkimotho/Tayarishe/issues/83) | Partial. The original SQLite exam leaked marks and keys at T+2 and reopened. Both stores now suppress provisional results in `test_inflight_exam_cannot_publish_temporary_results`. Exact retry and stale completion have separate tests. | Recover after process death on two signed devices and reconcile real ledger holds and expired workers. |
| [#84](https://github.com/Markkimotho/Tayarishe/issues/84) | Strict docs navigation and source links repaired. | Repeat both strict portals and link checks on the final docs commit. |
| [#85](https://github.com/Markkimotho/Tayarishe/issues/85) | PostgreSQL 16 tools match the archive server. Local app and billing restores passed. | Restore and downstream Chromium passed in candidate CI. Repeat for the release revision. |
| [#86](https://github.com/Markkimotho/Tayarishe/issues/86) | SDK 58 alignment passed Expo Doctor and clean bundle tests. | Candidate CI passed. Test native upgrade paths. |
| [#87](https://github.com/Markkimotho/Tayarishe/issues/87) | Clean npm 10.9.9 and 11.4.2 installs report zero vulnerabilities. The first CI attempt exposed an incompatible override range. | Verify signed builds. Review deprecated tooling before the next SDK upgrade. |
| [#88](https://github.com/Markkimotho/Tayarishe/issues/88) | Partial. A failed callback stays at sign-in. Local SDK tests cover concurrent token requests and retry. Chromium exercised callback, refresh and cross-tab logout with a synthetic issuer. Real HTTP streams stopped during logout. | Repeat with Logto in supported browsers and rotate credentials during streaming. |
| [#89](https://github.com/Markkimotho/Tayarishe/issues/89) | Web audit clean after updating cross-spawn, DOMPurify and ws. | Recheck production assets and dependency audit in CI. |
| [#90](https://github.com/Markkimotho/Tayarishe/issues/90) | Partial. An active registration did not guarantee control. The new smoke test requires actual interception before cold offline navigation. | Five cold starts and two broken updates passed in isolated Chromium. Repeat on installed browsers. |
| [#91](https://github.com/Markkimotho/Tayarishe/issues/91) | Partial. Module requests missed precached URL keys. The worker now resolves the app and reconnects in Chromium. A temporary browser profile upgraded from v2 to v3 and reopened offline. | Build-specific caches preserve the prior app during failed updates. Test installed browser upgrades on both phone platforms. |
| [#92](https://github.com/Markkimotho/Tayarishe/issues/92) | Self-hosted profile files are ignored and the read-only image recreation check uses a separate volume. | Check existing operator worktrees and backups. |
| [#93](https://github.com/Markkimotho/Tayarishe/issues/93) | Partial. Split prompt echoes and history contamination have regressions. Number recall failed at `375527a` and passed at `81a2a79` on the same local model. | Confirm actual recall and stream behavior on the release aliases. |
| [#94](https://github.com/Markkimotho/Tayarishe/issues/94) | Partial. The quiz gate now counts distinct valid rows against the requested volume. Seven contract tests cover bad responses and the threshold. | Obtain usable generated sets from release aliases and independently grade the keys. |
| [#95](https://github.com/Markkimotho/Tayarishe/issues/95) | Partial. Zero-width menu bars hid the mobile web icon. Chromium checks cover a visible control, focus return, interrupted dismissal and reduced motion. | Check touch, keyboard and screen reader behavior on mobile Safari and Android. |
| [#96](https://github.com/Markkimotho/Tayarishe/issues/96) | The live evaluation runs again. Three regression tests cover the evaluation path. The development model failed the quality threshold. | Repeat on the candidate models and review generated answers against independent marks. |
| [#97](https://github.com/Markkimotho/Tayarishe/issues/97) | Partial. The local model generated both interview questions from internal instructions. Both saved examples now fail validation. Six regressions cover repair, recovery, probes, quizzes and cards. | Review questions and references with release models, including short or paraphrased echoes. Existing stored sessions were left intact. |
| [#98](https://github.com/Markkimotho/Tayarishe/issues/98) | All four quality jobs passed with action runtime warnings. GitHub forced actions declaring Node.js 20 to run on Node.js 24. | Review the three workflows together, isolate upgrades from app changes and repeat quality and documentation builds without deploying. |
| [#99](https://github.com/Markkimotho/Tayarishe/issues/99) | A billing 404 hid the entire local profile. Chromium now reaches avatar editing after the 404 and preserves unrelated study preferences through reload. Unit tests check the absence of hosted purchase and deletion controls. | Repeat in an installed browser and confirm existing self-hosted learner records retain their monograms. |
| [#100](https://github.com/Markkimotho/Tayarishe/issues/100) | The shared avatar catalogue inherited Expo settings in web-only CI. A dedicated TypeScript configuration now lets a clean web installation pass all 166 tests and build without mobile dependencies. | Retain the web-only job when updating shared assets. |
| [#101](https://github.com/Markkimotho/Tayarishe/issues/101) | Failed library and deck reads offer retry. Web drafts survive a failed write. Mouse and touch checks cover horizontal swipes, vertical scrolling, short drags, overlapping decisions and a missed-card round. | Verify on installed touch browsers and signed devices with slow networks and assistive technology. |
| [#103](https://github.com/Markkimotho/Tayarishe/issues/103) | Hosted starts now replay one session for the same workspace, request key and settings. Changing settings returns 409. The regression counts one generation and checks separate accounts. | Check interrupted starts and ledger settlement on the release infrastructure. |
| [#104](https://github.com/Markkimotho/Tayarishe/issues/104) | Invalid flashcard stores return 503. Read errors, disk exhaustion and failed replacement preserve the original file. | Restore a known-good file before editing a damaged library. |
| [#105](https://github.com/Markkimotho/Tayarishe/issues/105) | Fresh SQLite stores include the lease token. Concurrent upgrades recheck the schema under a write lock. | Repeat the upgrade test on schema changes. |
| [#106](https://github.com/Markkimotho/Tayarishe/issues/106) | Five regressions cover saved session pricing, omitted or conflicting model choices and missing sessions. All five failed before the fix and passed afterward. | [Check both credit pools on a hosted test account](billing.md#verify-prices-in-model-info) and reconcile the ledger. |

## Related open issues outside the two checklists

These groups cover the earlier backlog without counting repeated provider work twice. They are outside the 145 checkbox total.

| Issues | Evidence and remaining work |
| --- | --- |
| #1, #22, #27, #32 | Workspace tests and deletion barriers cover local access and late usage writes. Real Logto claims, redirects, revocation and re-registration need a disposable tenant. |
| #2, #4, #8, #23, #28 | Local model selection, offline schemas and retrieval are exercised. Release aliases, GLM and DeepSeek evaluations and approved staging spend remain outstanding. |
| #3, #6 | File validation, isolated extraction, durable admission and restores have tests. Verify private deployment configuration, rollback and sustained load. |
| #5, #31 | Alert definitions and protected metrics exist. Acceptance needs delivered and resolved test incidents, including billing. |
| #7, #9, #18 | Coach and mobile interaction tests cover the main learner workflow. Compare diagram reviewers, actual devices and assistive technology with a human reference set. |
| #10 | Recheck public metadata and link previews against the chosen canonical origin. |
| #21, #26 | Ledger simulation cannot confirm Paddle sandbox events and reconciliation. |
| #24, #29 | The seller, domain and approved public disclosures require an owner decision. |
| #25, #30 | Measure actual guard overhead, reservation sizes and small-balance admission on approved models before changing pricing. |


## P1 evidence by issue

The native P1 label covered 60 issues at the start of this pass. Two data integrity reports and one Coach billing report bring the total to 63 as of 16 December 2026. The table groups 16 verified issues, 30 partial issues and 17 issues awaiting external evidence. It leaves GitHub state unchanged. Verified means the scoped engineering checks passed. Partial includes outstanding product work or a failed live test. External identifies the primary remaining dependency. The original 145 criteria above use a separate denominator.

| Evidence | P1 issues | Scope or remaining checks |
| --- | --- | --- |
| Verified | [#50](https://github.com/Markkimotho/Tayarishe/issues/50) | Interrupted conversations preserve partial output and support deliberate retry and thread reset. |
| Verified | [#41](https://github.com/Markkimotho/Tayarishe/issues/41) | Exam timing, attempted errors, per-topic omissions and difficulty advice have backend and UI regressions. |
| Verified | [#66](https://github.com/Markkimotho/Tayarishe/issues/66) [#72](https://github.com/Markkimotho/Tayarishe/issues/72) | Rotation and workspace-based history have local integration coverage. |
| Verified | [#74](https://github.com/Markkimotho/Tayarishe/issues/74) [#77](https://github.com/Markkimotho/Tayarishe/issues/77) [#85](https://github.com/Markkimotho/Tayarishe/issues/85) [#92](https://github.com/Markkimotho/Tayarishe/issues/92) | Profile volume recreation, profile ignores, pgvector compatibility and archive recovery are exercised. |
| Verified | [#84](https://github.com/Markkimotho/Tayarishe/issues/84) [#86](https://github.com/Markkimotho/Tayarishe/issues/86) [#89](https://github.com/Markkimotho/Tayarishe/issues/89) [#99](https://github.com/Markkimotho/Tayarishe/issues/99) [#100](https://github.com/Markkimotho/Tayarishe/issues/100) | Strict documentation builds, clean web and mobile builds, self-hosted avatar access and catalogue isolation have checks. |
| Verified | [#104](https://github.com/Markkimotho/Tayarishe/issues/104) [#105](https://github.com/Markkimotho/Tayarishe/issues/105) | Corrupt deck reads, failed writes and concurrent SQLite startup are covered. |
| Verified | [#1](https://github.com/Markkimotho/Tayarishe/issues/1) | Token and signed-issuer tests cover protected routes, roles, uploads, deletion, decks and vector isolation. See the [account runbook](accounts.md). |
| Partial | [#2](https://github.com/Markkimotho/Tayarishe/issues/2) [#3](https://github.com/Markkimotho/Tayarishe/issues/3) | Verify gateway limits, role boundaries and ingestion protections on the release configuration. |
| Partial | [#4](https://github.com/Markkimotho/Tayarishe/issues/4) [#44](https://github.com/Markkimotho/Tayarishe/issues/44) [#45](https://github.com/Markkimotho/Tayarishe/issues/45) [#46](https://github.com/Markkimotho/Tayarishe/issues/46) [#93](https://github.com/Markkimotho/Tayarishe/issues/93) [#94](https://github.com/Markkimotho/Tayarishe/issues/94) [#96](https://github.com/Markkimotho/Tayarishe/issues/96) [#97](https://github.com/Markkimotho/Tayarishe/issues/97) | Live model results fail. Repeat grounding, grading, Code, quiz and interview journeys for each proposed alias. |
| Partial | [#42](https://github.com/Markkimotho/Tayarishe/issues/42) [#43](https://github.com/Markkimotho/Tayarishe/issues/43) [#48](https://github.com/Markkimotho/Tayarishe/issues/48) [#49](https://github.com/Markkimotho/Tayarishe/issues/49) [#52](https://github.com/Markkimotho/Tayarishe/issues/52) [#56](https://github.com/Markkimotho/Tayarishe/issues/56) | Finish device timing, cross-subject drills, rendering, evidence review, scans and cost controls. |
| Partial | [#47](https://github.com/Markkimotho/Tayarishe/issues/47) [#62](https://github.com/Markkimotho/Tayarishe/issues/62) [#63](https://github.com/Markkimotho/Tayarishe/issues/63) | Repeat retrieval on release embeddings. Rehearse retention, crash recovery and upload charge reconciliation. |
| Partial | [#68](https://github.com/Markkimotho/Tayarishe/issues/68) [#69](https://github.com/Markkimotho/Tayarishe/issues/69) [#70](https://github.com/Markkimotho/Tayarishe/issues/70) [#71](https://github.com/Markkimotho/Tayarishe/issues/71) | Exercise slow startup, crash reporting, alerts and sustained staging load. |
| Partial | [#73](https://github.com/Markkimotho/Tayarishe/issues/73) [#75](https://github.com/Markkimotho/Tayarishe/issues/75) | Test delayed credits, filtered pagination, stale balances and account closure on connected clients. |
| Partial | [#79](https://github.com/Markkimotho/Tayarishe/issues/79) [#90](https://github.com/Markkimotho/Tayarishe/issues/90) [#91](https://github.com/Markkimotho/Tayarishe/issues/91) [#95](https://github.com/Markkimotho/Tayarishe/issues/95) [#101](https://github.com/Markkimotho/Tayarishe/issues/101) | Verify installed-browser upgrades, offline recovery, navigation and gestures on touch devices. |
| External | [#21](https://github.com/Markkimotho/Tayarishe/issues/21) [#22](https://github.com/Markkimotho/Tayarishe/issues/22) [#23](https://github.com/Markkimotho/Tayarishe/issues/23) [#26](https://github.com/Markkimotho/Tayarishe/issues/26) [#27](https://github.com/Markkimotho/Tayarishe/issues/27) [#28](https://github.com/Markkimotho/Tayarishe/issues/28) | Paddle sandbox, Logto and paid provider access are required for the duplicate provider tickets. |
| External | [#24](https://github.com/Markkimotho/Tayarishe/issues/24) [#29](https://github.com/Markkimotho/Tayarishe/issues/29) [#65](https://github.com/Markkimotho/Tayarishe/issues/65) | The owner must confirm the seller, production domain, support channels and disclosures. |
| External | [#51](https://github.com/Markkimotho/Tayarishe/issues/51) [#55](https://github.com/Markkimotho/Tayarishe/issues/55) [#64](https://github.com/Markkimotho/Tayarishe/issues/64) [#67](https://github.com/Markkimotho/Tayarishe/issues/67) [#80](https://github.com/Markkimotho/Tayarishe/issues/80) [#87](https://github.com/Markkimotho/Tayarishe/issues/87) [#103](https://github.com/Markkimotho/Tayarishe/issues/103) | Signed devices, store purchases, hosted issuer replay and a coordinated recovery drill require external evidence. |
| External | [#106](https://github.com/Markkimotho/Tayarishe/issues/106) | Credit reservations use the saved Coach model. Verify a resumed premium session and an open session against a hosted test ledger. |
