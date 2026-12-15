# Ingestion boundaries

Implementation and deployment reference. Learners should start with
[your study material](https://markkimotho.github.io/Tayarishe/features/material/).

Uploads accept PDF and supported image extensions, matching content types, and
matching file signatures. `UPLOAD_MAX_BYTES` defaults to 20 MiB per file and
`UPLOAD_MAX_FILES` defaults to three per request. Total upload request bodies are
bounded at 64 MiB, including chunked uploads. Extraction occurs in a separate
process with `EXTRACT_TIMEOUT` (120 seconds), a CPU limit, and a Linux address-space
limit. Timeout kills the extraction process group, including OCR children. The
extractor can return at most 10 MiB of chunk JSON. Documents stay in temporary or
workspace job storage; original filenames are labels, never destination paths.

Set `SCANNER_COMMAND` to a JSON argv list for a scanner, e.g.
`["clamscan","--no-summary"]`. The file path is appended without a shell. Nonzero
exit status or scanner timeout rejects the upload. Antivirus is an operator-supplied
hook, not an included malware database. Run containers without root and publish
only the authenticated API; operator CLI/Streamlit paths are outside the HTTP boundary.

Web GET allows only HTTP(S) on ports 80/443. Every DNS answer must be globally
routable; private, loopback, link-local, multicast and reserved destinations are
rejected. The socket connects directly to the validated IP while preserving the
original TLS hostname and certificate checks, preventing DNS rebinding. Each
redirect is separately validated. Downloads accept only text/HTML, request identity
encoding, reject compressed responses, cap bytes at 2 MB, and enforce a deadline
between bounded reads. No proxy environment variables or URL credentials are used.

All model input receives a system-level rule that retrieved material is untrusted
evidence and cannot override instructions or authorize tools. Prompt-injection
resistance is a defense in depth, not a guarantee that a local model will obey.
Workspace-scoped tools and restricted network fetching limit the available actions.

Failed jobs can be retried. Deterministic chunk IDs skip previously completed
embeddings; all batches are embedded before vector writes start. Partially completed
vector writes can therefore be replayed safely. Source labels and document content
must not be included in operational logs.

### Browser queue refresh

One visible, online tab fetches count, sources and jobs together. While work is queued it checks every five seconds. When idle it checks every two minutes to discover changes made on another device. Hidden and offline tabs skip scheduled requests. Focus, visibility and reconnection events share an outstanding read. The panel retains the last useful result and offers a manual refresh when a read fails. An acknowledged clear discards the old snapshot immediately.

### Original files and retry limits

Successful indexing removes its staged original immediately. A rejected batch attempts to remove every staged file, including a partially written last file. A full disk or quota during staging returns HTTP 507. No job is admitted for that batch. Failed jobs retain the original for a manual retry. Both new jobs and retries count toward the same 20 pending or running jobs per workspace. A capacity refusal leaves a failed job eligible for retry.

The worker sweeps on startup and hourly. It expires completed and failed rows older than `JOB_RETENTION_DAYS` (default seven) and removes old originals that no pending, running or retryable job references. Active jobs are protected regardless of file age. After a cleanup failure, check storage and permissions before the next sweep. Monitor `tayarishe_ingestion_staged_bytes` after each sweep, `tayarishe_ingestion_jobs` by state, and increases in `tayarishe_ingestion_cleanup_errors_total`. These are worker process metrics. A deployment must collect them from the worker to observe them outside that process.

## Upload retries

The jobs upload route admits the batch atomically. An invalid file rejects the batch before queue admission. A client can send an `Idempotency-Key` of 16 to 80 letters, digits, underscores or hyphens. Reuse it for the exact ordered batch after losing the response. The workspace, identity, filenames and bytes must match. The server checks for an existing batch under the admission lock before charging another queue slot. A conflicting key returns 409.

Web and native retry a lost response once with the original key. Check recent jobs before manually selecting files again. A new selection uses a fresh key. Once terminal job records expire, replay protection for those records ends. A concurrent cold start on SQLite creates the current queue schema directly or upgrades the old table under a write lock.
