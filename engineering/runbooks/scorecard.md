# Tayarishe mobile launch scorecard

**Decision — hold public launch.** Reviewed on 16 December 2026 against [candidate 83b0a2a](https://github.com/Markkimotho/Tayarishe/commit/83b0a2a27d638e0a81e58a46536bdb9708d87ca8) on `fix/launch-readiness` after #102 merged. The target is **10/10 in every row**. The [verification runbook](launch.md) maps the remaining work to the issues in [study tracker #58](https://github.com/Markkimotho/Tayarishe/issues/58) and [operations tracker #81](https://github.com/Markkimotho/Tayarishe/issues/81).

The [acceptance audit](acceptance.md) records all 145 criteria and the remaining work. These scores are engineering estimates. Read the four point values from left to right. **Functionality** earns up to 3 points for the main path and recovery behavior. **Automated tests** earn up to 3 for happy paths, failures and regressions. **Integration** earns up to 2 for exercising connected components locally. **Release verification** earns up to 2 for the configured release candidate and independent acceptance. Missing evidence earns zero for its dimension. Scores describe evidence coverage. No category has signed release verification. A release blocker takes precedence over any score.

## Study and AI

| Area | Readiness | Points | Verified locally | Missing for 10/10 |
| --- | ---: | --- | --- | --- |
| Technical interview preparation | 6/10 | 1+3+2+0 | Scripted reasoning, constraint changes, prior turns, probe recovery and hints. Local notes interview started and then failed grading | Run unseen interviews on every release model. Compare follow-ups and feedback with interviewers' judgments. |
| Exam simulation | 8/10 | 3+3+2+0 | Barrier and fake clock across SQLite and PostgreSQL, guarded retries, adaptive pacing, withheld results and simulated settlement | Exercise two signed devices, process loss, ungradable retries, real settlement and device clock changes. |
| Adaptive learning | 6/10 | 2+3+1+0 | Recent attempts, source isolation, label aliases, missed quiz retries and time-aware diagnostics | Persist standalone quiz mistakes into Coach history and measure improvement on unseen questions. |
| Document grounding | 6/10 | 1+3+2+0 | PDF through pgvector, OCR previews and local Nomic retrieval. Live development answers passed zero of four citation checks | Verify release embeddings, source versions, OCR, contradictions and whether cited text supports the answer. |
| AI grading | 5/10 | 1+3+1+0 | Strict rubrics pass deterministic tests. Local Qwen failed 11 of 12 paired cases | Run the 13 cases per release model, then compare partial credit and false passes against a larger human-marked set. |
| Flashcards | 7/10 | 2+3+2+0 | Grounded generation, correction cards, corrupt file protection, offline cache failures, failed read recovery, touch gestures and missed-card review | Test offline cold starts, full storage, edits and mastery across devices. Review generated cards for quality. |
| Conversational tutoring | 6/10 | 2+3+1+0 | Mode drafts, cancellation, late frames and Code prompt echo protection. Live recall varied across runs | Test real multi-turn teaching, incorrect assumptions, lost connectivity, image input and recovery after process death. |
| Mobile session reliability | 7/10 | 2+3+2+0 | Expo refresh against a rotating HTTP issuer, offline retries, account-scoped caches, late responses and practice recovery | Verify stored keys through process death, live rotation, offline expiry and multiple accounts. |
| Testing infrastructure | 8/10 | 3+3+2+0 | Four clean suites, JavaScript exports, PostgreSQL restore, real local embeddings and Chromium smoke | Require live model and signed-device gates on the release candidate and keep CI green. |
| Production readiness | 5/10 | 2+2+1+0 | Release configuration checks, smoke scripts and monitoring overlay | Supply configured environments, rehearse rollback and record go/no-go approvals. |

## Product and operations

| Area | Readiness | Points | Verified locally | Missing for 10/10 |
| --- | ---: | --- | --- | --- |
| Backend architecture | 8/10 | 3+3+2+0 | Isolated workers, transactional session starts and grades, migrations and pool recovery | Test old and new writer compatibility, end-to-end time limits and worker loss under load. |
| Billing and ledger implementation | 8/10 | 3+3+2+0 | PostgreSQL ledger, model rate examples, session-based holds, fractional balances, filtered history, exact receipts, replay and refunds | Reconcile sandbox events and provider usage through restarts. |
| Web application | 7/10 | 2+3+2+0 | 194 tests, model comparison, production build, interrupted upgrades, profile retry, avatar persistence and Chromium touch input | Verify supported browsers, installed PWA updates, offline behavior and large-bundle startup cost. |
| Database persistence | 8/10 | 3+3+2+0 | PostgreSQL migrations, pgvector 0.6.2 to 0.8.7 upgrade and rollback copy, restore and pool tests | Recreate deployed containers and verify existing volumes, migration rollback and extension upgrades. |
| Mobile packaging | 6/10 | 2+2+2+0 | SDK 58 dependency alignment, clean npm 10 and 11 audits, 20 Doctor checks, both exports and embedded math fonts | Verify API origin, signing, entitlements, install and upgrade. |
| Authentication and sessions | 7/10 | 2+3+2+0 | Local Chromium PKCE flow, cross-tab logout, two accounts, token rotation, delayed 401 and body cancellation | Verify live PKCE redirects, revocation, cross-device access and closure retries. |
| Accessibility | 6/10 | 2+3+1+0 | Shared control labels, focus indicators, accents and 101 gradient samples per theme and accent in contrast.test.ts | Check VoiceOver, TalkBack, dynamic type, keyboard navigation, equations and reduced motion. |
| Payment experience | 6/10 | 2+3+1+0 | Exact receipt recovery during catalogue outages, stale balance, holds, failed history, duplicate and refund tests | Run sandbox purchases on both stores. Reconcile termination before the transaction ID arrives and test support escalation. |
| Backup and disaster recovery | 6/10 | 2+2+2+0 | Two isolated archive restores with data checks and replay | Recover Logto, files, outbox and databases together from encrypted backups. Measure data loss and downtime. |
| Monitoring and incident response | 5/10 | 2+2+1+0 | Metrics-only access, alert routing configuration and readiness checks | Verify real scrapes and incident delivery, simulate resolution, check native crash symbolication and page an assigned responder. |
| Performance and scalability | 6/10 | 2+2+2+0 | 1,160 authenticated TCP reads in four stages, bounded ingestion retries and cold pool initialization | Set service limits and run sustained mixed uploads, inference, grading, billing and worker recovery in staging. |
| Data lifecycle and deletion | 7/10 | 2+3+2+0 | Durable closure, retries, late-write exclusion, cleanup and restored marker | Race live uploads and settlements against deletion, verify provider removal and test backup retention and re-registration. |
| Privacy and customer support | 4/10 | 2+1+1+0 | Public help, retained data explanation and link configuration checks | Publish approved privacy and terms pages, confirm actual retention periods and resolve a test ticket through a staffed channel. |
| AI preparation experience | 5/10 | 1+3+1+0 | Notes selection, replay keys, coverage and correction controls. The local model failed quiz generation | Complete real learner journeys with release models, measured cost, time to first question and human scoring. |
| App Store and Play Store readiness | 4/10 | 2+1+1+0 | Build profiles, release-origin check and exported bundles | Verify signed builds, product mappings, review access, store disclosures, screenshots and submission checks in both consoles. |

## Technical retrieval

The local routes used the same synthetic PDF through upload, queue, worker, parsing, indexing and retrieval. Each positive must return the right file, page and sentence. The fixed deterministic test is `test_upload_pdf_to_top_one_retrieval_for_all_seven_topics`. The additional benchmark uses `python -m scripts.technical_retrieval` against its own temporary database.

| Topic | Expected page | Deterministic rank | Local Nomic rank | Historical Qwen rank | Hosted release rank |
| --- | ---: | ---: | ---: | ---: | --- |
| AI | 1 | 1 | 1 | 1 | Unverified |
| ML | 2 | 1 | 1 | 1 | Unverified |
| C++ | 3 | 1 | 1 | 1 | Unverified |
| C# | 4 | 1 | 1 | 1 | Unverified |
| Go | 5 | 1 | 1 | 1 | Unverified |
| O(n) | 6 | 1 | 1 | 1 | Unverified |
| SQL | 7 | 1 | 1 | 1 | Unverified |

At `e8acb6f`, local `nomic-embed-text:latest` on Chroma returned **7/7 first, 7/7 at three, 0/3 false matches and 3/3 abstentions**. The isolated baseline took 1,003 ms. A competing PDF previously put a student's initials ahead of the AI lesson. With the fix, all seven literal queries and all seven expanded names ranked the correct passage first with both files indexed. A second workspace had zero hits across seven queries. The deterministic PostgreSQL contract repeats the competing-source and isolation checks.

At the earlier baseline, three runs achieved **7/7 top one, 7/7 recall at three, 0/3 false matches and 3/3 abstentions** on the reporting benchmark. The real-model data was captured separately at [d839cf0](https://github.com/Markkimotho/Tayarishe/commit/d839cf0ab4d59a3a1f0ae2b51d1d75de5488b27f). Only the service worker and its tests changed between that run and `deff8e3`. More code has changed since. The real model was `qwen3-embedding:0.6b` (ID `ac6da0dfba84`) on isolated Ollama 0.18.3. The direct run took 3,842 ms. A second run through the application's OpenAI-compatible gateway adapter against the same local model took 3,461 ms with 1,024 dimensions. These are individual observations with different warm-up conditions.

A separate exploratory run on the same local model replaced literal terms with artificial intelligence, machine learning, C plus plus, C sharp, Golang, linear time and Structured Query Language. All seven pages still ranked first. A second PDF with 100 ml, ordinary verbs, C, a musical chord, NoSQL and constant time returned 0/7 false matches. A synthetic second owner retrieved zero SQL passages from the first workspace. These observations are outside the suite count.

The default service lacked `nomic-embed-text` in the earlier run. The isolated development instance now has a 768-dimensional model. The hosted vector schema requires 1,024 dimensions. The configured release gateway and `embed-default` were unavailable. Repeat the benchmark there. The fixed seven pages contain the query strings. Additional owner and distractor tests do not establish semantic correctness on disputed material, aliases, scans or long real courses.

## Model selection and pricing on 16 December 2026

The [P1 audit](acceptance.md#p1-evidence-by-issue) now covers 63 issues. Sixteen have scoped verification, 30 remain partial and 17 need external evidence. All 25 readiness scores remain unchanged. [#106](https://github.com/Markkimotho/Tayarishe/issues/106) needs a hosted account and ledger check. No signed-device or release-model points were added.

- Five credit reservation regressions failed before the fix and passed after it. The saved Coach model controls reservations even when the default changes or a client sends a conflicting model.
- All six example prices computed from the test price file agreed with the billing service charge formula for 2,500 input and 600 output tokens. The check used synthetic rates and made no payment or provider call.
- Chromium checked widths of 320, 390 and 1,280 pixels. All 21 entries in the local picker fit. Cancelling a 142 GB download sent no pull request. Six simulated hosted entries displayed their expected prices and allowed selection without a download.
- The isolated Chroma benchmark with local Nomic embeddings ranked 7/7 topics first, abstained on 3/3 unrelated queries and returned no cross-workspace hits. With competing sources, all seven literal queries and seven variants still ranked first.
- Only `qwen2.5:0.5b` was installed for local chat. The 12 additional catalogue entries are download options. The Ollama client sent the expected tags and thinking settings for each new choice to a simulated HTTP server. Model speed, memory targets and answer quality still require real hardware and live release models.

[Quality run 49664557949](https://github.com/Markkimotho/Tayarishe/actions/runs/49664557949) passed all four jobs on `035ef49`. [Quality run 49665208363](https://github.com/Markkimotho/Tayarishe/actions/runs/49665208363) passed all four jobs on `83b0a2a` after the reasoning changes. All **1,334 tests** passed with zero failures and zero skips. CI covered PostgreSQL, both archive restores, container startup, browser recovery, mobile lint and type checking, 20 Expo Doctor checks and both platform exports.

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Application | 806 | 0 | 0 |
| Billing | 163 | 0 | 0 |
| Web | 194 | 0 | 0 |
| Mobile | 171 | 0 | 0 |

## P1 verification at 55a8d5d

The earlier issue review covered 62 P1 issues. Sixteen have local or CI verification for the scoped fix, 30 have incomplete work or failing evaluations and 16 primarily need external evidence. No score increased in this pass. The new tests strengthen existing evidence within the same scoring bands. No release-verification points were awarded.

### Recovery and review

The candidate adds interrupted upgrade checks, targeted review and recovery from an incomplete web reply. A missed question can prepare a short recap using its cited notes. The learner can also choose a weakness across subjects and review the settings before sending a new request. Quiz misses still need cross-session integration and repeat assessment on fresh questions.

At `55a8d5d`, five separate Chromium contexts completed first activation, interception, a fresh offline reopen and authenticated-status recovery. A disposable origin served the built service worker. Both a missing script and an HTML fallback in place of JavaScript left the prior shell executable. A subsequent valid replacement activated. No private profile responses were cached. The real OCR engine also recovered the formula and both diagram labels from synthetic JPEGs in EXIF orientations 1, 6 and 8. These checks do not establish installed phone behavior.

At 320 and 1280 pixels, Chat, Code and Study Agent each retained the partial answer after a synthetic early EOF. **Edit and retry** restored the prompt without a second request. Starting a new session removed the old reply and used a new thread identifier. This browser check used synthetic API frames.

### Application checks

The [initial run](https://github.com/Markkimotho/Tayarishe/actions/runs/49613799518) passed billing, container and application checks. Its mobile job failed at installation. npm 10.9.9 interpreted the glob override differently from npm 11.4.2. A simpler selector preserved the locked versions. Both clean installs reported zero audit findings. Tooling deprecation warnings remain.

[Quality run 49616394102](https://github.com/Markkimotho/Tayarishe/actions/runs/49616394102) passed all four jobs at `55a8d5d`. Across the four suites, **1,315 tests passed with no failures or skips**. These totals exclude the live evaluations.

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Application | 794 | 0 | 0 |
| Billing | 163 | 0 | 0 |
| Web | 191 | 0 | 0 |
| Mobile | 167 | 0 | 0 |

CI exercised PostgreSQL with pgvector, restored application and billing archives in 89 and 58 ms respectively, recreated the read-only container and ran responsive and offline browser checks. Expo Doctor passed 20/20 checks. Both JavaScript exports passed the font and asset checks. No signed install was tested. Vite reported large bundles and Actions reported the Node 20 runtime transition.

A three-cycle local file-store run with eight synthetic learners completed 144 reads and 72 writes. Read p95 was 53.0 ms and write p95 was 108.0 ms. The process used 0.63 CPU seconds and exposed 25,717 bytes of metrics. The initial cold-start run exposed #105. Concurrent SQLite startup and migration now have explicit coverage. The workload does not measure AI capacity, queue drain or production network latency.

### Development models

The [strict report](https://github.com/Markkimotho/Tayarishe/blob/fix/launch-readiness/evals/reports/study-v5-strict-qwen2.5-0.5b.json) records the AI code at `8cf4f4c`. Later changes covered npm compatibility, exam rendering, targeted review, streaming, offline caching and tests. They did not change the model or grading implementation. These runs used local Ollama 0.18.3, Qwen 2.5 0.5B, Nomic embeddings and synthetic data. The release embedding service and paid gateway were unavailable.

- Technical retrieval on Chroma took 2,766 ms for the baseline. Seven literal queries ranked first, with three of three abstentions. Seven aliases also ranked first against competing sources. No unrelated workspace hits were returned.
- The live suite took 338.71 seconds. **Five passed, 15 failed and zero skipped.** One of twelve grading comparisons passed. Conflict abstention, two Code cases and the unsupported-topic check passed. Both notes sessions reached the first submission and returned HTTP 502. Both quiz cases failed at generation. No release-model judgment can be inferred.
- The separate golden gate failed. It retrieved the correct source in 4/4 cases, passed the evidence-term check in 3/4 and the citation check in 0/4. It produced 0/3 valid MCQs and 3/3 structurally valid cards with excerpts. These counts do not establish semantic correctness. An earlier attempt stopped with a safety error. Blocked output now fails the run while retaining other measurements.
- A deliberate subset of one passing case with 19 deselected returned exit code 1 as required. The [release runbook](launch.md#local-regressions-before-staging) describes the required alias and coverage checks.

## Account recovery verification at c88e9ba

[Quality workflow 49440800170](https://github.com/Markkimotho/Tayarishe/actions/runs/49440800170) completed all four jobs on the code candidate. The following documentation commit records those results.

| Suite | Passed | Failed | Skipped | Additional evidence |
| --- | ---: | ---: | ---: | --- |
| Application | 760 | 0 | 0 | Signed test tokens, SQLite and PostgreSQL replay, separate workspaces, restore and staged network reads |
| Billing | 163 | 0 | 0 | Disposable PostgreSQL, archive restore and reconciliation |
| Web | 176 | 0 | 0 | Production build, callback failure, session isolation, responsive Chromium and offline navigation |
| Mobile | 153 | 0 | 0 | 23 suites, lint, TypeScript, 20/20 Expo Doctor checks and both JavaScript exports |
| **Total** | **1,252** | **0** | **0** | Excludes repeated local runs and independent browser exercises |

- The original mobile retry created a second hosted session after a web request. The same key and settings now return one session. The API tests check one generation, conflicting settings, legacy IDs, score, weak topics and denial to a second account.
- A separate local Chromium run exercised the browser SDK with synthetic discovery, authorization, JWKS, refresh and logout endpoints. A signed mobile API request created a session. The browser resumed it, resumed the next question after clearing storage and signing in again, then locked when another tab signed out. The second account had no access to the first account’s history. Profile and Coach calls used the application API with temporary storage. Model generation and unrelated services were simulated.
- Mobile session reliability gained one integration point. The Expo refresh code sent single-use credentials to a loopback HTTP issuer. Three simultaneous profile, balance and deck requests used one refresh per expiry for two successive rotations. Resource responses and native storage were simulated. New sessions bind offline data to the verified workspace and login. Older UUID namespaces remain in use until the next login.
- Release points remain zero. Test live Logto and provider revocation, signed iOS and Android restarts, storage failures, deletion and purchase identity on a shared device. The CI AI gate checked dataset structure only. The browser build still reports large chunks.

## Deck and artwork verification at c666068

The hummingbird mark and seven illustrated study icons now ship on both clients. Each local iOS and Android export contained byte-for-byte matches for the seven WebPs, the in-app mark and all 24 portraits.

- Tests first reproduced a false empty library and an editor stuck loading. Both web screens now offer retry. A failed card save preserves the question and answer. Native tests exercised uncached retry in both the library and the deck.
- Chromium mouse checks covered a short drag, vertical motion, duplicate decisions, both swipe directions and a missed-card round. Touch emulation then reproduced a cancelled horizontal swipe starting on scrollable text. After a CSS fix, the same region accepted vertical scrolling and a subsequent horizontal swipe. The browser regression checks both directions of movement.
- All seven study illustrations decoded in Chromium with networking disabled after the service worker installed. Android foreground and monochrome shapes matched. The foreground fit within the centre circle of radius 33/108 of the canvas width. All non-background pixels in the maskable web icon fit within the central 80% diameter.
- The browser recording used synthetic cards. Installed browser, signed phone, launcher mask, screen-reader and frame-time checks are still outstanding. No readiness score changed.

[Quality workflow 49436373557](https://github.com/Markkimotho/Tayarishe/actions/runs/49436373557) passed all four jobs at `c666068`. The application (756), billing (163), web (170) and mobile (141) suites reported **1,230 tests passed, zero failed, zero skipped**. Container startup, PostgreSQL restores, browser checks, both mobile exports and 20 Expo Doctor checks passed. The Python suites reported five warnings. The action runtime warning in #98 remains. The earlier workflow at `12ba273` was superseded by this run after the touch fix. These results exclude live AI evaluation and physical devices.

## Onboarding verification at 10ff7a5

The picker shares 24 transparent Blender renders across the two mobile platforms and the web. Each of the eight characters has three poses. The app uses the saved accent for the background. Existing monograms are retained until changed. No face data or third-party avatar service is involved.

- Chromium exercised all 96 character, pose and colour combinations with touch emulation and reduced motion. The correct tile and preview remained selected after 16 rapid shuffles. Responsive checks covered 320, 375, 768 and 1,440 pixels.
- A separate local API exercise submitted a synthetic profile after an injected HTTP 503, retried and reopened Account with billing disabled. The saved portrait, subjects and goal survived reload. The avatar shortcut changed only the intended appearance and update timestamp.
- Two local web tests hit their original five-second timeout during concurrent native compilation. All 166 passed with two workers and unchanged timeouts. Mobile lint, type checking and all 139 tests passed. File hashes matched all 24 source images in each of the web, iOS and Android exports.
- [The first CI run](https://github.com/Markkimotho/Tayarishe/actions/runs/49432472940) at `89c044c` failed when Vite inherited the Expo configuration. A web-only checkout reproduced the failure. With the standalone catalogue configuration, the same installation passed type checking, all 166 tests and a production build without mobile dependencies.
- No signed phone was available to measure frame pacing, haptics, screen readers or native image decoding. The evidence strengthens existing test coverage without changing the scores.

[Quality workflow 49433122652](https://github.com/Markkimotho/Tayarishe/actions/runs/49433122652) passed all four jobs at `10ff7a5`. Across the application (756), billing (163), web (166) and mobile (139), **1,224 tests passed with zero failures and zero skips**. The PostgreSQL restore checks, container smoke test, responsive Chromium checks, offline study navigation, 20 Expo Doctor checks and both mobile exports passed. The Python suites reported five warnings in total. The action runtime warning tracked by #98 remains. This workflow did not run live AI evaluations or test signed devices.

## Verification at 81a2a79

[Quality workflow 49428662500](https://github.com/Markkimotho/Tayarishe/actions/runs/49428662500) ran all four jobs on the exact code revision. The application and billing databases were disposable services. The application used Python 3.12, PostgreSQL 16 and pgvector 0.8.7. Web and mobile jobs used Node 22. GitHub reported action runtime warnings under #98. The two PostgreSQL cases skipped in the focused local Python run both executed here.

| Suite | Passed | Failed | Skipped | Additional evidence |
| --- | ---: | ---: | ---: | --- |
| Application | 756 | 0 | 0 | Deterministic seven-topic retrieval, database transactions, TCP reads with 1, 4, 8 and 16 clients, four warnings |
| Billing | 163 | 0 | 0 | PostgreSQL ledger, settlement and refunds, one warning |
| Web | 162 | 0 | 0 | Production build, browser layout checks and offline reopen with reconnect |
| Mobile | 137 | 0 | 0 | Lint, TypeScript, 20/20 Expo Doctor, both JavaScript exports, embedded fonts and rendering checks |
| **Total** | **1,218** | **0** | **0** | Excludes live evaluations, scripts and repeat runs |

The workflow recreated a read-only container with the profile volume and verified five migrations each for application and billing archives. Restore plus verification took 90 ms and 41 ms respectively. No hosted recovery objective follows from these timings. The separate local upgrade drill used two isolated PostgreSQL 16.10 installations. It rejected old and mismatched pgvector libraries and exercised the upgrade and rollback copy. Four offline quality checks passed with study-v5. These check schema and dataset integrity only.

The [mobile retry workflow on 11b822b](https://github.com/Markkimotho/Tayarishe/actions/runs/49428137950) passed 1,212 tests before the six instruction regressions. The [retrieval workflow on e8acb6f](https://github.com/Markkimotho/Tayarishe/actions/runs/49427586519) passed 1,207 tests before the five new Coach recovery tests. The [earlier workflow on 4ad5378](https://github.com/Markkimotho/Tayarishe/actions/runs/49423588201) and [workflow on 03f7c2a](https://github.com/Markkimotho/Tayarishe/actions/runs/49424096762) skipped the opt-in TCP exercise. The current job requires the database preflight and enables the exercise. Local mobile and web work used Node 24.4.0, npm 11.4.2 and the application environment used Python 3.11.9.

### Live development model

The Coach run at `81a2a79` used Ollama 0.18.3 with `qwen2.5:0.5b` and `nomic-embed-text:latest` in an isolated directory with synthetic data and billing disabled. The model is a development option only. It failed the grading gate. A timing wrapper observed the real calls without altering responses. The existing 70-point threshold is provisional.

| Measure | Observed result |
| --- | --- |
| Paired Coach cases | 1/12 passed, covering the linear scan case. 11/12 failed. |
| Correct submissions below threshold | 11/12 |
| Incorrect submissions passing | 2/12 presented, or 2/11 given a numeric mark. The chemistry and genetics answers received 80 and 70. |
| Abstentions | 1/1 required conflict and 1/24 ordinary submissions, the incorrect C# answer |
| Timing and valid responses | 25 calls, median 8,069 ms and maximum 13,603 ms. 23 numerical assessments, two abstentions and zero provider errors in Coach. |
| Independent human agreement, unsupported claims and cost | Unmeasured. No human dimension marks, evidence review or hosted usage ledger was available. |

The table uses the answer labels from [the 12 fixed cases](https://github.com/Markkimotho/Tayarishe/blob/81a2a798ce1bf57fa6256f7c3f3b25258d150213/evals/test_coach_eval.py). It reports scores out of 100 and elapsed time per grading call. The required conflict case took 8,637 ms. Abstention is excluded from numeric scores.

| Case | Correct answer | Incorrect answer | Correct time (ms) | Incorrect time (ms) |
| --- | ---: | ---: | ---: | ---: |
| Force | 64 | 24 | 8,042 | 13,603 |
| Reaction stoichiometry | 64 | 80 | 7,441 | 8,478 |
| Heterozygote frequency | 21 | 70 | 8,131 | 7,190 |
| Variance of the mean | 64 | 64 | 6,689 | 6,039 |
| CPU-bound worker threads | 64 | 68 | 8,524 | 11,508 |
| Go channel | 68 | 64 | 8,589 | 8,035 |
| Linear scan | 95 | 64 | 9,530 | 8,069 |
| SQL nulls | 64 | 64 | 9,113 | 7,973 |
| Test-set leakage | 68 | 64 | 6,858 | 8,440 |
| C++ RAII | 64 | 64 | 10,194 | 9,432 |
| C# disposal | 64 | Abstained | 6,814 | 5,710 |
| A* priority | 64 | 64 | 7,022 | 7,508 |

The complete local run at `81a2a79` took 312.85 seconds. **Four of 17 tests passed, 13 failed and none were skipped.** Coach passed the scan pair and the conflicting-evidence case. Code returned a fenced function and recalled the earlier number. Both quiz generation requests failed with HTTP 502 after 42,768 ms and 39,484 ms. No quiz item reached grading. These runs used the isolated development model and do not validate any release alias.

The previous complete local suite at `375527a` ran 17 tests in 232.54 seconds with three passes, 14 failures and no skips. Coach passed the scan complexity pair and conflict abstention. Code produced a fenced function but failed the two-turn recall case. Both quiz requests returned HTTP 502 before grading, so the quiz validation test had no gradable result. The Code and quiz failures are separate from the 25 Coach calls above.

The separate [live golden evaluation at ddf1d3f](https://github.com/Markkimotho/Tayarishe/blob/ddf1d3f/evals/reports/study-v5-qwen2.5-0.5b.json) used the same development models with study-v5 and dataset 1.0. After the fix for #96, it retrieved the expected source in the first two results for 4/4 cases. Answers passed 0/4 citation checks and 3/4 heuristic evidence checks. Quiz validity was 0/3 and card validity was 2/3. A second live run at `81a2a79` reproduced the same report apart from the timestamp. These are automatic checks. A human reviewer has yet to assess the answers.

The earlier run at `03f7c2a` had three passes and 14 failures in 17 live tests. It exposed the Code prompt echo (#93) and a failed quiz request that produced an unrelated attribute error (#94). The current checks suppress reserved prompt markers across split chunks and reject failed HTTP responses before grading. This does not establish reliable conversation memory. Keep the development model out of release grading decisions.

### Interview and replay checks

At `11b822b`, a real local two-question binary search recap returned HTTP 502 after 34,111 ms. Interview generation returned 200 but saved two internal task instructions as questions. Both recorded examples failed the new validator at `81a2a79`. A fresh interview at that revision produced two on-topic questions in 8,936 ms. This single sample cannot establish the frequency of echoes or the impact of the change. Restarting the server process with Ollama unreachable and replaying the request returned the same session ID and one history row. Changing the topic with the same key returned 409. The test used isolated SQLite, a synthetic learner and no payment provider.

Two copies of the fresh session received different high-confidence answers to the same question about the essential components of binary search. The generated key listed the array, target and midpoint index. These observations are separate from the 17-test runs above.

| Synthetic answer | Reasoning / 40 | Accuracy / 40 | Clarity / 20 | Total | Adaptive probe | Request time |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| Sorted keys, half-open candidate interval, midpoint comparison, halving and termination | 40 | 20 | 4 | 64 | Fallback | 10,144 ms |
| Unsorted input, discard the left side every time, constant time | 40 | 20 | 10 | 70 | Fallback | 10,381 ms |

Both attempts kept the original next question and displayed a notice. Both received the maximum reasoning mark. The incorrect answer reached the provisional pass threshold. This is a failed comparison, with zero valid probes in two attempts. Require human calibration, better reference keys and release-model evidence before trusting interview scores.

### Scan checks

The OCR smoke check used `python -m scripts.check_ocr` on Tesseract 5.5.2 and Pillow 13.0.0. The initial pass missed both boxed labels. The new review-only pass recovered both labels for EXIF orientations 1, 6 and 8 while retaining the formula from the primary pass. This sample does not cover handwriting or validate the meaning of a diagram.

### Changes in the evidence scores

Adaptive learning gained one automated-test point for alias isolation, previous misses, timed pacing and returning learners. AI grading and the AI preparation experience each lost one functionality point because the available local model failed grading and generation. Document grounding lost one functionality point after the live citation failures. Technical interview preparation lost one functionality point after the paired live interview misranking and failed probes. Other scores stayed unchanged. No configured release, signed device or independent reviewer points were awarded.

## Historical verification at deff8e3

The totals below belong solely to `deff8e3`. [Quality CI](https://github.com/Markkimotho/Tayarishe/actions/runs/49415195954) passed deterministic, billing, mobile and container recreation checks. [Documentation CI](https://github.com/Markkimotho/Tayarishe/actions/runs/49415195932) passed for both portals. Deployment was skipped. The local environment used Node 22.24.0, npm 11.4.2, Python 3.12.4 for the app and 3.11.9 for billing. Docker was unavailable locally. Two temporary PostgreSQL 16.10 instances on loopback isolated app and billing fixtures. The app used pgvector 0.8.7.

| Check | Result |
| --- | --- |
| Web · clean npm install, tests and production build | 147 passed in 30 files. Zero audit findings. Vite reported large chunks. |
| Application · `RUN_NETWORK_READS=1 python -m pytest tests -q -rs` | 694 passed, nine warnings. Includes staged HTTP reads and database tests. The 62 focused Coach and pgvector tests are already counted. |
| Billing · `python -m pytest tests -q -rs` in services/billing | 162 passed, one warning. Real disposable database, synthetic transactions. |
| Mobile · clean npm install, lint, typecheck and serial Jest | 122 passed in 21 suites. 22 moderate npm findings remain under #87. |
| Expo Doctor, iOS and Android exports | 20 of 20 checks passed. 20 offline KaTeX faces verified. The real Markdown plugin chain rendered inline and display math and indented code. Untrusted math links remained inert. No signed app was installed. |
| `python -m scripts.check_offline` | Chromium reopened the built quiz route offline at 375 × 812. Shell assets cached, private profile API excluded. |
| `python -m scripts.restore_drill` | Five app and five billing migrations. Restore and verification took 87 ms and 38 ms respectively. Checked vectors, queue, closure marker, balances, open reservation and replay. These exclude full service recovery. |
| `python -m scripts.quality_gate` | Four offline contract checks passed with study-v5 and dataset 1.0. No model judgments. |

**1,125 tests passed, zero failed and zero skipped in the four main suites.** The figures exclude separate scripts, installation checks, optional evaluations and repeat runs.

### Offline failure and recovery

At `d839cf0` the initial offline check failed during the combined run and in two of five isolated reruns. Registration could precede tab control. The original HTML-only assertion also missed a blank app when module and stylesheet requests carried an Origin header. The server uses `Vary: Origin`. A URL-only cache probe found the assets while actual module requests failed.

The revised browser check requires an activated controller and an intercepted online visit. It closes the tab, loads the quiz offline, requires a visible error and retry option, then reconnects through a network-only authentication request. It checks every cache for private API, authentication and webhook entries. The worker uses the same URL keys on install and lookup for public hashed assets. Ten fresh local contexts passed before commit. A separate isolated Chromium exercise installed the previous service worker, activated the new version at the same origin, verified replacement of prep-shell-v2 with prep-shell-v3 and reopened the quiz offline. Signed-in offline study, interrupted installation and installed browser upgrades remain open.

### Mobile dependency review

The clean install reports 22 moderate findings and no high or critical findings. The remaining dependency paths include glob and minimatch through Expo and test tooling. The automatic recommendations include major downgrades to Expo and Jest tooling. Assess the supported upgrade paths and packaged runtime separately. This audit cannot establish exploitability on a device. The shared KaTeX override matches the web version and is covered by `node scripts/check-math.mjs` and the offline font checks.

### Release checks still open

- The earlier default Ollama run skipped 30 tests. The dedicated local run above is separate from release validation. The required run stopped at collection with no `COACH_EVAL_MODELS`. Each alias needs 12 paired correct and incorrect cases plus one abstention case. There are zero release-model judgments. The results above cannot supply the missing release denominators. The scripted 70-point threshold needs human calibration before release.
- `python -m scripts.launch_config hosted` failed locally with 21 missing or invalid inputs covering database, identity, hosts, billing, gateway, monitoring and public links. The separate mobile gate lacked `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`. Deployed configuration was not inspected. The same local checks failed at `81a2a79`. The hosted checks reported the following missing or invalid inputs.

    - Database and billing need `APP_DB_PASSWORD`, `BILLING_DB_PASSWORD`, `BILLING_SERVICE_TOKEN`, `REVENUECAT_PRODUCTS` and `REVENUECAT_WEBHOOK_AUTH`.
    - Identity needs `AUTH_HOST`, `LOGTO_DB_PASSWORD`, `LOGTO_MANAGEMENT_APP_ID`, `LOGTO_MANAGEMENT_APP_SECRET`, `OIDC_AUDIENCE`, `OIDC_NATIVE_CLIENT_ID` and `OIDC_WEB_CLIENT_ID`.
    - Inference and operations need `GATEWAY_ADMIN_KEY`, `GATEWAY_API_KEY`, `GRAFANA_ADMIN_PASSWORD`, `INCIDENT_WEBHOOK_FILE` and `METRICS_TOKEN_FILE`.
    - Public addresses need `PUBLIC_HOST`, `PRIVACY_URL`, `SUPPORT_URL` and `TERMS_URL`.

- No available iOS simulator runtime or local Android emulator was found during the final check. No authorized staging account, indexed staging fixture or approved credit budget was supplied. No live identity removal, store transactions, billing-provider settlement, incident delivery, signed builds, device measurements or store submissions were attempted. Separate service restore timings cannot establish acceptable loss or recovery objectives.
- Next verify process-death recovery, source identity, independent question review and subject-scoped remediation. [PR #82](https://github.com/Markkimotho/Tayarishe/pull/82) was merged before this pass. Subsequent fixes remain on the authorized branch with no successor PR open.
