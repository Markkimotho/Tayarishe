# Tayarishe mobile launch scorecard

**Decision — hold public launch.** Reviewed on 15 December 2026 against [candidate 375527a](https://github.com/Markkimotho/Tayarishe/commit/375527a64bb02417354bd8df7abcb0a39a901835) on `fix/launch-readiness` after #82 merged. The target is **10/10 in every row**. The [verification runbook](launch.md) maps the remaining work to the issues in [study tracker #58](https://github.com/Markkimotho/Tayarishe/issues/58) and [operations tracker #81](https://github.com/Markkimotho/Tayarishe/issues/81).

The [acceptance audit](acceptance.md) records all 145 criteria and the remaining work. These scores are engineering estimates. Read the four point values from left to right. **Functionality** earns up to 3 points for the main path and recovery behavior. **Automated tests** earn up to 3 for happy paths, failures and regressions. **Integration** earns up to 2 for exercising connected components locally. **Release verification** earns up to 2 for the configured release candidate and independent acceptance. Missing evidence earns zero for its dimension. Scores describe evidence coverage. No category has signed release verification. A release blocker takes precedence over any score.

## Study and AI

| Area | Readiness | Points | Verified locally | Missing for 10/10 |
| --- | ---: | --- | --- | --- |
| Technical interview preparation | 7/10 | 2+3+2+0 | Scripted reasoning, constraint changes, prior turns, malformed probe recovery and dimension-specific hints | Run unseen interviews on every release model. Compare follow-ups and feedback with interviewers' judgments. |
| Exam simulation | 8/10 | 3+3+2+0 | Barrier and fake clock across SQLite and PostgreSQL, guarded retries, adaptive pacing, withheld results and simulated settlement | Exercise two signed devices, process loss, ungradable retries, real settlement and device clock changes. |
| Adaptive learning | 6/10 | 2+3+1+0 | Recent attempts, source isolation, label aliases, missed quiz retries and time-aware diagnostics | Persist standalone quiz mistakes into Coach history and measure improvement on unseen questions. |
| Document grounding | 7/10 | 2+3+2+0 | PDF through pgvector, filename filter, exact excerpts, synthetic OCR and historical local Qwen retrieval | Verify release embeddings, source versions, OCR, contradictions and whether cited text supports the answer. |
| AI grading | 5/10 | 1+3+1+0 | Strict rubrics pass deterministic tests. Local Qwen failed 11 of 12 paired cases | Run the 13 cases per release model, then compare partial credit and false passes against a larger human-marked set. |
| Flashcards | 7/10 | 2+3+2+0 | Grounded generation, correction cards, offline cache failures and serialized rapid decisions | Test offline cold starts, full storage, edits and mastery across devices. Review generated cards for quality. |
| Conversational tutoring | 6/10 | 2+3+1+0 | Mode drafts, cancellation, late frames and Code prompt echo protection. Live recall failed | Test real multi-turn teaching, incorrect assumptions, lost connectivity, image input and recovery after process death. |
| Mobile session reliability | 6/10 | 2+3+1+0 | Shared refresh, isolated caches, pending-grade resume, delayed 401 protection and logout races | Persist generation keys across process death. Test live rotation, offline expiry and multiple accounts. |
| Testing infrastructure | 8/10 | 3+3+2+0 | Four clean suites, JavaScript exports, PostgreSQL restore, real local embeddings and Chromium smoke | Require live model and signed-device gates on the release candidate and keep CI green. |
| Production readiness | 5/10 | 2+2+1+0 | Release configuration checks, smoke scripts and monitoring overlay | Supply configured environments, rehearse rollback and record go/no-go approvals. |

## Product and operations

| Area | Readiness | Points | Verified locally | Missing for 10/10 |
| --- | ---: | --- | --- | --- |
| Backend architecture | 8/10 | 3+3+2+0 | Isolated workers, transactional session starts and grades, migrations and pool recovery | Test old and new writer compatibility, end-to-end time limits and worker loss under load. |
| Billing and ledger implementation | 8/10 | 3+3+2+0 | PostgreSQL ledger, fractional balances, filtered history, exact receipts, replay and refunds | Reconcile sandbox events and provider usage through restarts. |
| Web application | 7/10 | 2+3+2+0 | 162 tests, production build, response cancellation, polling and Chromium offline smoke | Verify supported browsers, installed PWA updates, offline behavior and large-bundle startup cost. |
| Database persistence | 8/10 | 3+3+2+0 | PostgreSQL migrations, pgvector 0.6.2 to 0.8.7 upgrade and rollback copy, restore and pool tests | Recreate deployed containers and verify existing volumes, migration rollback and extension upgrades. |
| Mobile packaging | 6/10 | 2+2+2+0 | SDK 58 dependency alignment, 20 Doctor checks, both exports and embedded math fonts | Resolve remaining npm findings, verify API origin, signing, entitlements, install and upgrade. |
| Authentication and sessions | 7/10 | 2+3+2+0 | Test issuer, rotating refresh simulation, delayed 401, obsolete tokens and in-flight body cancellation | Verify live PKCE redirects, revocation, cross-device access and closure retries. |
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

Both local routes used the same synthetic PDF through upload, queue, worker, parsing, indexing and retrieval. Each positive must return the right file, page and sentence. The fixed deterministic test is `test_upload_pdf_to_top_one_retrieval_for_all_seven_topics`. The additional benchmark uses `python -m scripts.technical_retrieval` against its own temporary database.

| Topic | Expected page | Deterministic rank | Local Qwen rank | Hosted release rank |
| --- | ---: | ---: | ---: | --- |
| AI | 1 | 1 | 1 | Unverified |
| ML | 2 | 1 | 1 | Unverified |
| C++ | 3 | 1 | 1 | Unverified |
| C# | 4 | 1 | 1 | Unverified |
| Go | 5 | 1 | 1 | Unverified |
| O(n) | 6 | 1 | 1 | Unverified |
| SQL | 7 | 1 | 1 | Unverified |

At the earlier baseline, three runs achieved **7/7 top one, 7/7 recall at three, 0/3 false matches and 3/3 abstentions** on the reporting benchmark. The real-model data was captured separately at [d839cf0](https://github.com/Markkimotho/Tayarishe/commit/d839cf0ab4d59a3a1f0ae2b51d1d75de5488b27f). Only the service worker and its tests changed between that run and `deff8e3`. More code has changed since. The real model was `qwen3-embedding:0.6b` (ID `ac6da0dfba84`) on isolated Ollama 0.18.3. The direct run took 3,842 ms. A second run through the application's OpenAI-compatible gateway adapter against the same local model took 3,461 ms with 1,024 dimensions. These are individual observations with different warm-up conditions.

A separate exploratory run on the same local model replaced literal terms with artificial intelligence, machine learning, C plus plus, C sharp, Golang, linear time and Structured Query Language. All seven pages still ranked first. A second PDF with 100 ml, ordinary verbs, C, a musical chord, NoSQL and constant time returned 0/7 false matches. A synthetic second owner retrieved zero SQL passages from the first workspace. These observations are outside the suite count.

The default service lacked `nomic-embed-text` in the earlier run. The isolated development instance now has a 768-dimensional model. The hosted vector schema requires 1,024 dimensions. The configured release gateway and `embed-default` were unavailable. Repeat the benchmark there. The fixed seven pages contain the query strings. Additional owner and distractor tests do not establish semantic correctness on disputed material, aliases, scans or long real courses.

## Verification at 375527a

[Quality workflow 49425252128](https://github.com/Markkimotho/Tayarishe/actions/runs/49425252128) ran all four jobs on the exact code revision. The application and billing databases were disposable services. The application used Python 3.12, PostgreSQL 16 and pgvector 0.8.7. Web and mobile jobs used Node 22.

| Suite | Passed | Failed | Skipped | Additional evidence |
| --- | ---: | ---: | ---: | --- |
| Application | 743 | 0 | 0 | Deterministic seven-topic retrieval, database transactions, TCP reads with 1, 4, 8 and 16 clients, four warnings |
| Billing | 163 | 0 | 0 | PostgreSQL ledger, settlement and refunds, one warning |
| Web | 162 | 0 | 0 | Production build, browser layout checks and offline reopen with reconnect |
| Mobile | 132 | 0 | 0 | Lint, TypeScript, 20/20 Expo Doctor, both JavaScript exports, embedded fonts and rendering checks |
| **Total** | **1,200** | **0** | **0** | Excludes live evaluations, scripts and repeat runs |

The workflow recreated a read-only container with the profile volume and verified five migrations each for application and billing archives. Restore plus verification took 66 ms and 46 ms respectively. No hosted recovery objective follows from these timings. The separate local upgrade drill used two isolated PostgreSQL 16.10 installations. It rejected old and mismatched pgvector libraries and exercised the upgrade and rollback copy. Four offline quality checks passed with study-v5. These check schema and dataset integrity only.

The [earlier workflow on 4ad5378](https://github.com/Markkimotho/Tayarishe/actions/runs/49423588201) and [workflow on 03f7c2a](https://github.com/Markkimotho/Tayarishe/actions/runs/49424096762) skipped the opt-in TCP exercise. The current job requires the database preflight and enables the exercise. Local mobile and web work used Node 24.4.0, npm 11.4.2 and the application environment used Python 3.11.9.

### Live development model

The local evaluation used Ollama 0.18.3 with `qwen2.5:0.5b` and `nomic-embed-text:latest` in an isolated directory with synthetic data and billing disabled. The model is a development option only. It failed the grading gate. A timing wrapper observed the real calls without altering responses. The existing 70-point threshold is provisional.

| Measure | Observed result |
| --- | --- |
| Paired Coach cases | 1/12 passed, covering the linear scan case. 11/12 failed. |
| Correct submissions below threshold | 11/12 |
| Incorrect submissions passing | 2/12 presented, or 2/11 given a numeric mark. The chemistry and genetics answers received 80 and 70. |
| Abstentions | 1/1 required conflict and 1/24 ordinary submissions, the incorrect C# answer |
| Timing and valid responses | 25 calls, median 6,475 ms and maximum 12,878 ms. 23 numerical assessments, two abstentions and zero provider errors in Coach. |
| Independent human agreement, unsupported claims and cost | Unmeasured. No human dimension marks, evidence review or hosted usage ledger was available. |

The complete local suite at `375527a` ran 17 tests in 232.54 seconds with three passes, 14 failures and no skips. Coach passed the scan complexity pair and conflict abstention. Code produced a fenced function but failed the two-turn recall case. Both quiz requests returned HTTP 502 before grading, so the quiz validation test had no gradable result. The Code and quiz failures are separate from the 25 Coach calls above.

The OCR smoke check used `python -m scripts.check_ocr` on Tesseract 5.5.2 and Pillow 13.0.0. The initial pass missed both boxed labels. The new review-only pass recovered both labels for EXIF orientations 1, 6 and 8 while retaining the formula from the primary pass. This sample does not cover handwriting or validate the meaning of a diagram.

The earlier run at `03f7c2a` had three passes and 14 failures in 17 live tests. It exposed the Code prompt echo (#93) and a failed quiz request that produced an unrelated attribute error (#94). The current checks suppress reserved prompt markers across split chunks and reject failed HTTP responses before grading. This does not establish reliable conversation memory. Keep the development model out of release grading decisions.

### Changes in the evidence scores

Adaptive learning gained one automated-test point for alias isolation, previous misses, timed pacing and returning learners. AI grading and the AI preparation experience each lost one functionality point because the available local model failed grading and generation. Other scores stayed unchanged. No configured release, signed device or independent reviewer points were awarded.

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
- `python -m scripts.launch_config hosted` failed locally with 21 missing or invalid inputs covering database, identity, hosts, billing, gateway, monitoring and public links. The separate mobile gate lacked `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`. Deployed configuration was not inspected.
- No authorized staging account, indexed staging fixture or approved credit budget was supplied. No live identity removal, store transactions, billing-provider settlement, incident delivery, signed builds, device measurements or store submissions were attempted. Separate service restore timings cannot establish acceptable loss or recovery objectives.
- Next verify process-death recovery, source identity, independent question review and subject-scoped remediation. [PR #82](https://github.com/Markkimotho/Tayarishe/pull/82) was merged before this pass. Subsequent fixes remain on the authorized branch with no successor PR open.
