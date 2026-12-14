# Tayarishe mobile launch scorecard

**Decision — hold public launch.** Reviewed on 15 December 2026 against [candidate deff8e3](https://github.com/Markkimotho/Tayarishe/commit/deff8e36be5ef1143738e1bdec632d4b15351180) on PR #82. The target is **10/10 in every row**. The [verification runbook](launch.md) maps the remaining work to the issues in [study tracker #58](https://github.com/Markkimotho/Tayarishe/issues/58) and [operations tracker #81](https://github.com/Markkimotho/Tayarishe/issues/81).

The [acceptance audit](acceptance.md) records all 145 criteria and the remaining work. These scores are engineering estimates. Read the four point values from left to right. **Functionality** earns up to 3 points for the main path and recovery behavior. **Automated tests** earn up to 3 for happy paths, failures and regressions. **Integration** earns up to 2 for exercising connected components locally. **Release verification** earns up to 2 for the configured release candidate and independent acceptance. Missing evidence earns zero for its dimension. Scores describe evidence coverage. No category has signed release verification. A release blocker takes precedence over any score.

## Study and AI

| Area | Readiness | Points | Verified locally | Missing for 10/10 |
| --- | ---: | --- | --- | --- |
| Technical interview preparation | 7/10 | 2+3+2+0 | Written answers, prior turns, bounded probes, constraint changes and targeted feedback in test_coach.py | Run unseen interviews on every release model. Compare follow-ups and feedback with interviewers' judgments. |
| Exam simulation | 8/10 | 3+3+2+0 | Barrier and fake clock across SQLite and PostgreSQL, guarded retries, pacing, withheld results and simulated settlement | Exercise two signed devices, process loss, ungradable retries, real settlement and device clock changes. |
| Adaptive learning | 5/10 | 2+2+1+0 | Subject filter, five attempts per topic in 100 recent sessions, time presets and correction cards | Connect standalone quiz misses, resolve topic aliases and measure improvement on fresh questions. |
| Document grounding | 7/10 | 2+3+2+0 | PDF through pgvector, filename filter, exact excerpts and real local Qwen retrieval | Verify release embeddings, source versions, OCR, contradictions and whether cited text supports the answer. |
| AI grading | 6/10 | 2+3+1+0 | Rubric totals, abstention and rejection of invented dimensions and boolean scores in test_rubric.py | Run the 13 live cases per model, then compare partial credit and false passes against a larger human-marked set. |
| Flashcards | 7/10 | 2+3+2+0 | Grounded generation, correction cards, offline cache failures and serialized rapid decisions | Test offline cold starts, full storage, edits and mastery across devices. Review generated cards for quality. |
| Conversational tutoring | 6/10 | 2+3+1+0 | Mobile mode drafts, buffered cancellation, interrupted text, retry and late frame tests | Test real multi-turn teaching, incorrect assumptions, lost connectivity, image input and recovery after process death. |
| Mobile session reliability | 6/10 | 2+3+1+0 | Shared refresh, isolated caches, pending-grade resume, delayed 401 protection and logout races | Persist generation keys across process death. Test live rotation, offline expiry and multiple accounts. |
| Testing infrastructure | 8/10 | 3+3+2+0 | Four clean suites, JavaScript exports, PostgreSQL restore, real local embeddings and Chromium smoke | Require live model and signed-device gates on the release candidate and keep CI green. |
| Production readiness | 5/10 | 2+2+1+0 | Release configuration checks, smoke scripts and monitoring overlay | Supply configured environments, rehearse rollback and record go/no-go approvals. |

## Product and operations

| Area | Readiness | Points | Verified locally | Missing for 10/10 |
| --- | ---: | --- | --- | --- |
| Backend architecture | 8/10 | 3+3+2+0 | Isolated workers, transactional session starts and grades, migrations and pool recovery | Test old and new writer compatibility, end-to-end time limits and worker loss under load. |
| Billing and ledger implementation | 8/10 | 3+3+2+0 | PostgreSQL ledger tests, exact receipt lookup, replay and refunds | Reconcile sandbox events and provider usage through restarts. |
| Web application | 7/10 | 2+3+2+0 | 147 tests, production build, stale authentication isolation and Chromium offline smoke | Verify supported browsers, installed PWA updates, offline behavior and large-bundle startup cost. |
| Database persistence | 8/10 | 3+3+2+0 | Live disposable PostgreSQL, pgvector, migrations, archive restore and pool tests | Recreate deployed containers and verify existing volumes, migration rollback and extension upgrades. |
| Mobile packaging | 6/10 | 2+2+2+0 | SDK 58 dependency alignment, 20 Doctor checks, both exports and embedded math fonts | Resolve remaining npm findings, verify API origin, signing, entitlements, install and upgrade. |
| Authentication and sessions | 7/10 | 2+3+2+0 | Test issuer, rotating refresh simulation, delayed web 401 and obsolete token tests | Verify live PKCE redirects, revocation, cross-device access and closure retries. |
| Accessibility | 6/10 | 2+3+1+0 | Shared control labels, focus indicators, accents and 101 gradient samples per theme and accent in contrast.test.ts | Check VoiceOver, TalkBack, dynamic type, keyboard navigation, equations and reduced motion. |
| Payment experience | 6/10 | 2+3+1+0 | Persistent receipt lookup, pending state, account switching, duplicate and refund tests | Run sandbox purchases on both stores. Reconcile termination before the transaction ID arrives and test support escalation. |
| Backup and disaster recovery | 6/10 | 2+2+2+0 | Two isolated archive restores with data checks and replay | Recover Logto, files, outbox and databases together from encrypted backups. Measure data loss and downtime. |
| Monitoring and incident response | 5/10 | 2+2+1+0 | Metrics-only access, alert routing configuration and readiness checks | Verify real scrapes and incident delivery, simulate resolution, check native crash symbolication and page an assigned responder. |
| Performance and scalability | 6/10 | 2+2+2+0 | Staged TCP reads and cold pool initialization | Set service limits and run sustained mixed uploads, inference, grading, billing and worker recovery in staging. |
| Data lifecycle and deletion | 7/10 | 2+3+2+0 | Durable deletion stage, retry, access block, cleanup and restored closure marker | Race live uploads and settlements against deletion, verify provider removal and test backup retention and re-registration. |
| Privacy and customer support | 4/10 | 2+1+1+0 | Public help, retained data explanation and link configuration checks | Publish approved privacy and terms pages, confirm actual retention periods and resolve a test ticket through a staffed channel. |
| AI preparation experience | 6/10 | 2+3+1+0 | Notes selection, four modes, replay keys, partial-set messaging and review controls | Complete real learner journeys with release models, measured cost, time to first question and human scoring. |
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

All three local runs achieved **7/7 top one, 7/7 recall at three, 0/3 false matches and 3/3 abstentions** on the reporting benchmark. The real-model data was captured separately at [d839cf0](https://github.com/Markkimotho/Tayarishe/commit/d839cf0ab4d59a3a1f0ae2b51d1d75de5488b27f). Only the service worker and its tests changed between that run and the candidate. The real model was `qwen3-embedding:0.6b` (ID `ac6da0dfba84`) on isolated Ollama 0.18.3. The direct run took 3,842 ms. A second run through the application's OpenAI-compatible gateway adapter against the same local model took 3,461 ms with 1,024 dimensions. These are individual observations with different warm-up conditions.

A separate exploratory run on the same local model replaced literal terms with artificial intelligence, machine learning, C plus plus, C sharp, Golang, linear time and Structured Query Language. All seven pages still ranked first. A second PDF with 100 ml, ordinary verbs, C, a musical chord, NoSQL and constant time returned 0/7 false matches. A synthetic second owner retrieved zero SQL passages from the first workspace. These observations are outside the suite count.

The default local model `nomic-embed-text` was absent and the default run failed indexing. The configured release gateway and `embed-default` were unavailable. Repeat the benchmark there. The fixed seven pages contain the query strings. Additional owner and distractor tests do not establish semantic correctness on disputed material, aliases, scans or long real courses.

## Candidate verification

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

- The optional evaluation suite skipped 30 tests because the default Ollama service lacked the required models. The required run stopped at collection with no `COACH_EVAL_MODELS`. Each alias needs 12 paired correct and incorrect cases plus one abstention case. Live judgments are zero. False passes, false fails, rubric agreement, unsupported claims, latency and credit cost have no valid denominator. The scripted 70-point threshold needs human calibration before release.
- `python -m scripts.launch_config hosted` failed locally with 21 missing or invalid inputs covering database, identity, hosts, billing, gateway, monitoring and public links. The separate mobile gate lacked `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`. Deployed configuration was not inspected.
- No authorized staging account, indexed staging fixture or approved credit budget was supplied. No live identity removal, store transactions, billing-provider settlement, incident delivery, signed builds, device measurements or store submissions were attempted. Separate service restore timings cannot establish acceptable loss or recovery objectives.
- Next verify process-death recovery, source identity, independent question review and subject-scoped remediation. Keep [PR #82](https://github.com/Markkimotho/Tayarishe/pull/82) in draft until release evidence has been reviewed.
