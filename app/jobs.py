"""Ingestion queue with leases, heartbeats and workspace-scoped access (SQLite files or Postgres)."""
import errno
import hashlib
import json
import logging
import threading
import time
import uuid
from pathlib import Path

from fastapi import APIRouter, File, Header, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from prometheus_client import Gauge, Counter

from app.config import get_base_settings
from app.jobs_store import BatchConflict, BatchReplay, SqliteStore, get_store, QueueFull
from app.workspace import workspace_id, identity_id, request_id
from app.upload_safety import validate_upload

router = APIRouter(prefix='/api/kb/jobs', tags=['Ingestion jobs'])
BACKLOG = Gauge('tayarishe_ingestion_jobs', 'Ingestion jobs by state', ['state'])
WORKER_HEARTBEAT = Gauge('tayarishe_worker_heartbeat_timestamp', 'Worker heartbeat timestamp')
JOB_RESULTS = Counter('tayarishe_ingestion_results_total', 'Ingestion outcomes', ['status'])


STAGING_BYTES = Gauge('tayarishe_ingestion_staged_bytes', 'Bytes of regular staged files observed at the last sweep')
CLEANUP_ERRORS = Counter('tayarishe_ingestion_cleanup_errors_total', 'Staged files that could not be removed or inspected')


def _unlink(path: Path) -> bool:
    try:
        path.unlink(missing_ok=True)
        return True
    except OSError:
        CLEANUP_ERRORS.inc()
        logging.getLogger('app.jobs').warning('staged_upload_cleanup_failed')
        return False


class UnreadableUpload(ValueError):
    """No text survived extraction."""


def store():
    """The queue store for the configured storage backend."""
    return get_store()


def database():
    """SQLite connection context (self-hosted files). Kept for tools and tests that touch the file directly."""
    return SqliteStore().database()


def admit(items):
    try:
        store().admit(workspace_id.get(), identity_id.get(), items)
    except QueueFull:
        raise HTTPException(429, 'Workspace ingestion queue is full. Retry later.') from None
    return [dict(id=key, state='pending', source=payload.get('source')) for key, _, payload in items]


def enqueue(kind, payload):
    return admit([(uuid.uuid4().hex, kind, payload)])[0]


def snapshot(row):
    # Expose the original display name only. Paths and scrape prompts stay server-side.
    source = json.loads(row['payload']).get('source') if row['kind'] == 'file' else None
    result = row['result'].copy()
    if result.pop('ocr_chunk', None):
        result['ocr_preview'] = True
    return dict(id=row['id'], source=source, state=row['state'], attempts=row['attempts'],
                result=result, error=row['error'])


@router.get('')
def list_jobs():
    return {'jobs': [snapshot(r) for r in store().list(workspace_id.get())]}


@router.get('/{job_id}')
def get_job(job_id: str):
    row = store().get(workspace_id.get(), job_id)
    if not row:
        raise HTTPException(404, 'Job not found')
    return snapshot(row)


@router.get('/{job_id}/preview')
def preview(job_id: str):
    from app.vectorstore import ocr_preview
    row = store().get(workspace_id.get(), job_id)
    key = row['result'].get('ocr_chunk') if row and row['state'] == 'completed' else None
    data = ocr_preview(key) if key else None
    if not data:
        raise HTTPException(404, 'This scan preview is no longer available.')
    return JSONResponse(data, headers={'Cache-Control': 'private, no-store'})


@router.post('/{job_id}/retry')
def retry_job(job_id: str):
    try:
        accepted = store().retry(workspace_id.get(), job_id)
    except QueueFull:
        raise HTTPException(429, 'Workspace ingestion queue is full. Retry later.') from None
    if not accepted:
        raise HTTPException(409, 'No failed job available to retry in this workspace')
    return get_job(job_id)


@router.post('/upload', status_code=202)
async def upload_jobs(files: list[UploadFile] = File(...),
                      idempotency_key: str | None = Header(None, pattern=r'^[a-zA-Z0-9_-]{16,80}$')):
    settings = get_base_settings()
    if len(files) > settings.upload_max_files:
        raise HTTPException(413, 'Too many files')
    staged = []
    manifest = []
    try:
        for index, file in enumerate(files):
            name = Path((file.filename or 'file').replace(chr(92), '/')).name
            data = await file.read(settings.upload_max_bytes + 1)
            try:
                validate_upload(data, name, file.content_type or 'application/octet-stream')
            except ValueError:
                raise HTTPException(415, f'File {index + 1} ({name[:100]}) failed the type, signature or size check. '
                                         'No files were queued. Remove or replace that file and retry.') from None
            folder = Path(settings.jobs_dir) / 'files' / workspace_id.get()
            folder.mkdir(parents=True, exist_ok=True)
            path = folder / (uuid.uuid4().hex + Path(name).suffix.lower())
            job_id = uuid.uuid4().hex
            if idempotency_key:
                scope = [workspace_id.get(), identity_id.get(), idempotency_key, index]
                job_id = hashlib.sha256(json.dumps(scope).encode()).hexdigest()[:32]
                manifest.append((name, hashlib.sha256(data).hexdigest()))
            staged.append((job_id, 'file', dict(path=str(path.resolve()), source=name)))
            path.write_bytes(data)
        if idempotency_key:
            digest = hashlib.sha256(json.dumps(manifest).encode()).hexdigest()
            for _, _, payload in staged:
                payload['batch'] = digest
        return {'jobs': admit(staged)}
    except BaseException as exc:
        for _, _, payload in staged:
            _unlink(Path(payload['path']))
        if isinstance(exc, BatchReplay):
            return {'jobs': [snapshot(row) for row in exc.rows]}
        if isinstance(exc, BatchConflict):
            raise HTTPException(409, 'Upload key already used for a different or expired batch. Check recent jobs.') from None
        if isinstance(exc, OSError) and exc.errno in (errno.ENOSPC, errno.EDQUOT):
            raise HTTPException(507, 'Upload storage is full. No files were queued. Try again later.') from None
        raise


@router.post('/scrape', status_code=202)
def scrape_job(body: dict):
    topic = body.get('topic', '')
    if not isinstance(topic, str) or not 1 <= len(topic.strip()) <= 500:
        raise HTTPException(422, 'A topic of 1–500 characters is required')
    return {'jobs': [enqueue('scrape', dict(topic=topic.strip(), num_results=3))]}


def claim():
    return store().claim(get_base_settings().job_lease_seconds)


def heartbeat(worker_id, job_id=None, run_token=None):
    counts = store().heartbeat(worker_id, job_id, run_token, get_base_settings().job_lease_seconds)
    WORKER_HEARTBEAT.set(time.time())
    for state in ('pending', 'running', 'failed', 'completed'):
        BACKLOG.labels(state).set(counts.get(state, 0))


def run_once(worker_id='embedded'):
    heartbeat(worker_id)
    job = claim()
    if not job:
        return False
    stop = threading.Event()
    def renew():
        while not stop.wait(10):
            heartbeat(worker_id, job['id'], job['run_token'])
    thread = threading.Thread(target=renew, daemon=True)
    thread.start()
    token = workspace_id.set(job['workspace'])
    rtoken = request_id.set(job['id'])
    try:
        from app.extraction import extract
        from app.scraper import search_and_scrape
        from app.vectorstore import ingest_documents
        payload = json.loads(job['payload'])
        from app.metered import job_scope
        # The meter wraps the whole job so a learner without credits costs us no extraction work.
        with job_scope(job['workspace'], 'kb_upload' if job['kind'] == 'file' else 'kb_scrape'):
            docs = extract(payload['path'], source_name=payload['source']) if job['kind'] == 'file' else search_and_scrape(**payload)
            if not docs:
                raise UnreadableUpload()
            added = ingest_documents(docs, job=job)
        result = dict(chunks_added=added)
        if job['kind'] == 'file' and docs[0].metadata.get('extraction') == 'ocr':
            result['ocr_chunk'] = docs[0].metadata.get('id')
        store().complete(job['id'], job['run_token'], result, time.time())
        JOB_RESULTS.labels('success').inc()
        if job['kind'] == 'file':
            current = store().get(job['workspace'], job['id'])
            if current and current['state'] == 'completed' and current['run_token'] == job['run_token']:
                _unlink(Path(payload['path']))
    except Exception as exc:
        # Raw parser/provider exceptions can contain private document fragments.
        message = exc.detail if getattr(exc, 'status_code', None) == 402 else 'Ingestion failed. Check readiness or retry with another file.'
        if isinstance(exc, UnreadableUpload):
            message = ('No readable text found. Try a clear, upright photo or a searchable PDF.'
                       if job['kind'] == 'file' else 'No readable web content found. Try a different topic.')
        store().fail(job['id'], job['run_token'], message, time.time())
        JOB_RESULTS.labels('error').inc()
        logging.getLogger('app.jobs').error('ingestion_failed', extra={'error_type': type(exc).__name__})
    finally:
        workspace_id.reset(token)
        request_id.reset(rtoken)
        stop.set()
        thread.join(timeout=1)
    return True


def queue_status():
    counts, last = store().status()
    for state in ('pending', 'running', 'failed', 'completed'):
        BACKLOG.labels(state).set(counts.get(state, 0))
    WORKER_HEARTBEAT.set(last)
    return {'worker': last > time.time() - 45, 'pending': counts.get('pending', 0), 'running': counts.get('running', 0)}


def cleanup_staging(now: float) -> int:
    # Snapshot candidates before querying the queue so new uploads cannot join
    # this sweep. Only files older than the retry window are eligible.
    settings = get_base_settings()
    before = now - settings.job_retention_days * 86400
    folder = Path(settings.jobs_dir) / 'files'
    candidates = []
    staged_bytes = 0
    for path in folder.glob('*/*'):
        if path.is_symlink() or path.parent.is_symlink():
            continue
        try:
            if not path.is_file():
                continue
            stat = path.stat()
            staged_bytes += stat.st_size
            if stat.st_mtime < before:
                candidates.append((path, stat.st_size))
        except FileNotFoundError:
            continue
        except OSError:
            CLEANUP_ERRORS.inc()
    retained = store().retained_paths(before)
    removed = 0
    for path, size in candidates:
        if str(path.resolve()) not in retained and _unlink(path):
            staged_bytes -= size
            removed += 1
    STAGING_BYTES.set(staged_bytes)
    return removed


def worker_loop(stop):
    worker = uuid.uuid4().hex
    cleanup_at = 0
    while not stop.is_set():
        if time.monotonic() >= cleanup_at:
            cleanup_at = time.monotonic() + 3600
            try:
                cleanup_staging(time.time())
            except Exception:
                logging.getLogger('app.jobs').error('staged_upload_cleanup_failed')
        try:
            if not run_once(worker):
                stop.wait(2)
        except Exception:
            logging.getLogger('app.jobs').exception('worker_failed')
            stop.wait(5)


if __name__ == '__main__':
    import signal
    from app.diagnostics import configure_logging
    configure_logging()
    stopped = threading.Event()
    signal.signal(signal.SIGTERM, lambda *_: stopped.set())
    signal.signal(signal.SIGINT, lambda *_: stopped.set())
    worker_loop(stopped)
