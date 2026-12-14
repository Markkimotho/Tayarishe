# Tayarishe mobile launch scorecard

**Decision — hold public launch.** Reviewed against [the tested implementation](https://github.com/Markkimotho/Tayarishe/commit/4b1e2bf5ee555f6c16c2e7e7d9ed026c3f16b349) on PR #82. The target is **10/10 in every row**. The [verification runbook](launch.md) maps the remaining work to the issues in [study tracker #58](https://github.com/Markkimotho/Tayarishe/issues/58) and [operations tracker #81](https://github.com/Markkimotho/Tayarishe/issues/81).

The numbers are engineering estimates. Read the four point values from left to right. **Functionality** earns up to 3 points for the main path and recovery behavior. **Automated tests** earn up to 3 for happy paths, failures and regressions. **Integration** earns up to 2 for exercising connected components locally. **Release verification** earns up to 2 for the configured release candidate and independent acceptance. Missing evidence earns zero for its dimension. This rubric is new, so score changes from the original audit cannot be interpreted as measured improvements. A release blocker takes precedence over any score.

## Study and AI

| Area | Readiness | Points | Verified locally | Missing for 10/10 |
| --- | ---: | --- | --- | --- |
| Technical interview preparation | 7/10 | 3+3+1+0 | Written answers, bounded probes, previous turns, four scripted systems topics and dimension scores | Run unseen interviews on every release model. Compare follow-ups and feedback with interviewers' judgments. |
| Exam simulation | 7/10 | 3+3+1+0 | Timers, answer-order checks, defer and revisit, late submissions, withheld marks, early finish and skipped items | Test interruption during grading, offline resume, expiry and device clock changes on signed builds. |
| Adaptive learning | 5/10 | 2+2+1+0 | Subject filter, latest five attempts per topic within 100 recent sessions, targeted prompts, correction cards | Connect standalone quiz misses, resolve topic aliases and measure improvement on fresh questions. |
| Document grounding | 7/10 | 2+3+2+0 | PDF ingestion through pgvector, technical term filtering, exact quote checks | Check production embeddings, explicit document selection, OCR noise, contradictory sources and whether passages support conclusions. |
| AI grading | 6/10 | 2+3+1+0 | Rubric totals, explicit abstention and invalid output handling | Run the 13 live cases per model, then compare partial credit and false passes against a larger human-marked set. |
| Flashcards | 7/10 | 3+2+2+0 | Grounded generation, resumable offline decks, correction cards without additional inference | Test offline cold starts, full storage, edits and mastery across devices. Review generated cards for quality. |
| Conversational tutoring | 6/10 | 2+3+1+0 | Separate threads, streaming, cancellation, early disconnect detection | Test real multi-turn teaching, incorrect assumptions, lost connectivity, image input and recovery after process death. |
| Mobile session reliability | 7/10 | 3+3+1+0 | Shared refresh, isolated caches, delayed 401 protection, keychain and logout races | Test Logto rotation, revoked sessions, offline expiry and device restarts with multiple accounts. |
| Testing infrastructure | 8/10 | 3+3+2+0 | Four passing suites, native JS exports, database and HTTP exercises | Confirm clean CI, Chromium, container recreation, live evaluation and native device checks on the release commit. |
| Production readiness | 5/10 | 2+2+1+0 | Release configuration checks, smoke scripts and monitoring overlay | Supply configured environments, rehearse rollback and record go/no-go approvals. |

## Product and operations

| Area | Readiness | Points | Verified locally | Missing for 10/10 |
| --- | ---: | --- | --- | --- |
| Backend architecture | 8/10 | 3+3+2+0 | API, worker, isolation, transactional sessions and pool recovery | Rehearse gateway failure, worker loss and rolling deploys under load. |
| Billing and ledger implementation | 8/10 | 3+3+2+0 | PostgreSQL ledger tests, exact receipt lookup, replay and refunds | Reconcile sandbox events and provider usage through restarts. |
| Web application | 7/10 | 3+3+1+0 | Component suite and production build | Verify supported browsers, installed PWA updates, offline behavior and large-bundle startup cost. |
| Database persistence | 8/10 | 3+3+2+0 | Live disposable PostgreSQL, pgvector, migrations, archive restore and pool tests | Recreate deployed containers and verify existing volumes, migration rollback and extension upgrades. |
| Mobile packaging | 7/10 | 3+2+2+0 | Both JS exports and packaged math fonts | Verify production API origin, native signing, entitlements, install and upgrade on both platforms. |
| Authentication and sessions | 7/10 | 3+3+1+0 | Test issuer, stale-token rejection, sign-in races and rotated refresh handling | Verify live PKCE redirects, revocation, cross-device access and closure retries. |
| Accessibility | 5/10 | 2+2+1+0 | Accessible button labels, progress states, contrast changes and native text fallback | Check VoiceOver, TalkBack, dynamic type, keyboard navigation, equations and reduced motion. |
| Payment experience | 6/10 | 2+3+1+0 | Persistent receipt lookup, pending state, account switching, duplicate and refund tests | Run sandbox purchases on both stores. Reconcile termination before the transaction ID arrives and test support escalation. |
| Backup and disaster recovery | 6/10 | 2+2+2+0 | Two isolated archive restores with data checks and replay | Recover Logto, files, outbox and databases together from encrypted backups. Measure data loss and downtime. |
| Monitoring and incident response | 5/10 | 2+2+1+0 | Metrics-only access, alert routing configuration and readiness checks | Verify real scrapes and incident delivery, simulate resolution, check native crash symbolication and page an assigned responder. |
| Performance and scalability | 6/10 | 2+2+2+0 | Staged TCP reads and cold pool initialization | Set service limits and run sustained mixed uploads, inference, grading, billing and worker recovery in staging. |
| Data lifecycle and deletion | 7/10 | 2+3+2+0 | Durable deletion stage, retry, access block, cleanup and restored closure marker | Race live uploads and settlements against deletion, verify provider removal and test backup retention and re-registration. |
| Privacy and customer support | 4/10 | 2+1+1+0 | Public help, retained data explanation and link configuration checks | Publish approved privacy and terms pages, confirm actual retention periods and resolve a test ticket through a staffed channel. |
| AI preparation experience | 6/10 | 2+3+1+0 | Notes mode, four practice modes and review controls | Complete real learner journeys with release models, measured cost, time to first question and human scoring. |
| App Store and Play Store readiness | 4/10 | 2+1+1+0 | Build profiles, release-origin check and exported bundles | Verify signed builds, product mappings, review access, store disclosures, screenshots and submission checks in both consoles. |

## Retrieval acceptance test

The test builds one PDF, queues it through the upload API, runs the parser and worker, indexes it in PostgreSQL and asks the application retriever for one result per query. Each matching sentence and page must be correct. The final distractor page includes “We go to the store and buy 100 ml of milk.” An absent subject must return an empty list.

| Query | Retrieved first | PDF page |
| --- | --- | ---: |
| AI | ✅ | 1 |
| ML | ✅ | 2 |
| C++ | ✅ | 3 |
| C# | ✅ | 4 |
| Go | ✅ | 5 |
| O(n) | ✅ | 6 |
| SQL | ✅ | 7 |

**7/7** using deterministic test embeddings. Reproduce with the [PDF test](https://github.com/Markkimotho/Tayarishe/blob/fix/launch-readiness/tests/test_pgvector_store.py) against a disposable pgvector database. Re-run against the hosted embedding model and a larger corpus before making a relevance claim for real notes.

## Verification record

| Check | Result |
| --- | --- |
| Application with disposable PostgreSQL and network reads enabled | 660 passed, four warnings |
| Billing with disposable PostgreSQL | 162 passed |
| Mobile | 98 passed across 19 suites. Lint and TypeScript passed. |
| Web | 136 passed. Production build succeeded with a chunk-size warning. |
| Expo | iOS and Android exports passed. Verified 20 offline KaTeX font faces. |
| Offline AI contract | Four dataset checks passed. No release model was exercised. |
| Archive rehearsal | Four app migrations and five billing migrations. Verified a vector lookup, queue state, closure marker, balances, open reservation and duplicate-credit prevention after restore. |
| Configuration | Release checks failed in this workspace. 21 hosted and three mobile variables were missing or invalid. The deployed settings were unavailable. |

**1,056 tests passed.** The TCP test used a single local Uvicorn process with synthetic accounts and PostgreSQL. One measured run produced the following results. The sample excludes inference, payment providers, mobile networks and sustained write traffic.

| Clients | Successful reads | p95 | Maximum |
| ---: | ---: | ---: | ---: |
| 1 | 40 | 48.7 ms | 56.4 ms |
| 4 | 160 | 63.4 ms | 71.5 ms |
| 8 | 320 | 60.9 ms | 73.2 ms |
| 16 | 640 | 85.5 ms | 111.0 ms |

Keep PR #82 in draft until the unresolved release checks have owners and evidence. Record the signed build, server commit, model aliases, environment, device versions and sanitized results on the linked issues. Never attach credentials, learner documents, raw receipts or private webhook URLs.
