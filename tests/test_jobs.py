import json
import time
from unittest.mock import patch
from fastapi.testclient import TestClient
from langchain_core.documents import Document

from app.api import app
from app.jobs import enqueue, claim, database, get_job, run_once
from app.workspace import workspace_id

client = TestClient(app)


def test_durable_queue_and_workspace_access():
    job = enqueue('scrape', dict(topic='physics', num_results=1))
    assert get_job(job['id'])['state'] == 'pending'
    token = workspace_id.set('other')
    try:
        from fastapi import HTTPException
        import pytest
        with pytest.raises(HTTPException):
            get_job(job['id'])
    finally:
        workspace_id.reset(token)


def test_interrupted_lease_is_reclaimed():
    job = enqueue('scrape', dict(topic='physics', num_results=1))
    assert claim()['id'] == job['id']
    assert claim() is None
    with database() as db:
        db.execute('UPDATE jobs SET lease=? WHERE id=?', (time.time() - 1, job['id']))
    assert claim()['id'] == job['id']
    assert get_job(job['id'])['attempts'] == 2


def test_worker_completion_and_safe_failure():
    docs = [Document(page_content='A fact', metadata=dict(id='a'))]
    good = enqueue('scrape', dict(topic='physics', num_results=1))
    with patch('app.scraper.search_and_scrape', return_value=docs), patch('app.vectorstore.ingest_documents', return_value=1):
        assert run_once()
    assert get_job(good['id'])['result']['chunks_added'] == 1
    bad = enqueue('scrape', dict(topic='physics', num_results=1))
    with patch('app.scraper.search_and_scrape', side_effect=RuntimeError('private document')):
        run_once()
    result = get_job(bad['id'])
    assert result['state'] == 'failed' and 'private' not in result['error']
    assert client.post(f"/api/kb/jobs/{bad['id']}/retry").status_code == 200


def test_upload_returns_job_without_extraction():
    with patch('app.extraction.extract') as extract:
        result = client.post('/api/kb/jobs/upload', files={'files': ('notes.pdf', b'%PDF-1.4', 'application/pdf')})
    assert result.status_code == 202
    assert result.json()['jobs'][0]['state'] == 'pending'
    extract.assert_not_called()


def test_bad_file_rejects_whole_batch_and_cleans_staging():
    from app.config import get_base_settings
    from pathlib import Path
    valid = ('files', ('notes.pdf', b'%PDF-1.4', 'application/pdf'))
    bad = ('files', ('bad.png', b'bad', 'image/png'))
    assert client.post('/api/kb/jobs/upload', files=[valid, bad]).status_code == 415
    assert not client.get('/api/kb/jobs').json()['jobs']
    assert not list(Path(get_base_settings().jobs_dir).rglob('*.pdf'))
    assert client.post('/api/kb/jobs/upload', files=[valid]).status_code == 202
    with patch('app.api.clear_vectorstore'):
        assert client.delete('/api/kb').status_code == 200
    assert not run_once()
    assert not list(Path(get_base_settings().jobs_dir).rglob('*.pdf'))


def test_mixed_scans_reconcile_by_file_without_exposing_staging_paths():
    files = [('files', (name, b'%PDF-1.4', 'application/pdf')) for name in ('notes.pdf', 'scan.pdf')]
    admitted = client.post('/api/kb/jobs/upload', files=files).json()['jobs']
    assert [item['source'] for item in admitted] == ['notes.pdf', 'scan.pdf']
    docs = [Document(page_content='A fact')]
    with patch('app.extraction.extract', side_effect=[docs, []]), patch('app.vectorstore.ingest_documents', return_value=0):
        assert run_once() and run_once()
    jobs = {j['source']: j for j in client.get('/api/kb/jobs').json()['jobs']}
    assert jobs['notes.pdf']['result']['chunks_added'] == 0
    assert jobs['scan.pdf']['state'] == 'failed'
    assert 'readable' in jobs['scan.pdf']['error']
    assert 'path' not in json.dumps(jobs) and 'payload' not in json.dumps(jobs)
    assert client.post(f"/api/kb/jobs/{jobs['scan.pdf']['id']}/retry").json()['source'] == 'scan.pdf'
    assert get_job(admitted[0]['id'])['state'] == 'completed'


def test_partial_disk_write_rolls_back_the_batch_and_reports_storage_unavailable(monkeypatch):
    import errno
    from pathlib import Path
    from app.config import get_base_settings

    original = Path.write_bytes
    attempts = []

    def short_write(path, data):
        attempts.append(path)
        if len(attempts) == 1:
            return original(path, data)
        original(path, data[:4])
        raise OSError(errno.ENOSPC, 'private filesystem detail')

    monkeypatch.setattr(Path, 'write_bytes', short_write)
    files = [('files', (name, b'%PDF-1.4', 'application/pdf')) for name in ('one.pdf', 'two.pdf')]
    response = client.post('/api/kb/jobs/upload', files=files)
    assert response.status_code == 507 and 'private' not in response.text
    assert len(attempts) == 2 and not list(Path(get_base_settings().jobs_dir).rglob('*.pdf'))
    assert not client.get('/api/kb/jobs').json()['jobs']


def test_scan_preview_is_on_demand_and_unavailable_after_chunk_removal(tmp_path):
    from unittest.mock import Mock
    image = tmp_path / 'notes.jpg'
    image.write_bytes(b'fixture')
    scan = Document(page_content='Private formula', metadata=dict(id='chunk', extraction='ocr', ocr_extra='Input Output'))
    job = enqueue('file', dict(path=str(image), source='notes.jpg'))
    url = f"/api/kb/jobs/{job['id']}/preview"
    assert client.get(url).status_code == 404
    with patch('app.extraction.extract', return_value=[scan]), patch('app.vectorstore.ingest_documents', return_value=1):
        assert run_once()
    assert get_job(job['id'])['result']['ocr_preview']
    assert 'Private formula' not in client.get('/api/kb/jobs').text
    collection = Mock()
    collection.get.return_value = dict(documents=['Private formula'], metadatas=[scan.metadata])
    with patch('app.vectorstore.get_vectorstore', return_value=Mock(_collection=collection)):
        response = client.get(url)
        assert response.json() == dict(text='Private formula', possible_labels='Input Output')
        assert 'no-store' in response.headers['cache-control']
        collection.get.assert_called_once_with(ids=['chunk'], include=['documents', 'metadatas'])
        collection.get.return_value = dict(documents=[], metadatas=[])
        assert client.get(url).status_code == 404


def test_simultaneous_legacy_upgrade_preserves_queue_and_accepts_new_work():
    from concurrent.futures import ThreadPoolExecutor
    from pathlib import Path
    import sqlite3
    from threading import Barrier
    from app.config import get_base_settings
    from app.jobs_store import SqliteStore

    root = Path(get_base_settings().jobs_dir)
    root.mkdir(exist_ok=True)
    conn = sqlite3.connect(root / 'jobs.sqlite3')
    with conn:
        conn.execute('''CREATE TABLE jobs (
            id TEXT PRIMARY KEY, workspace TEXT, owner TEXT, kind TEXT, payload TEXT,
            state TEXT, attempts INTEGER, lease REAL, updated REAL, result TEXT, error TEXT)''')
        conn.execute("INSERT INTO jobs (id, workspace, state) VALUES ('old', 'local', 'pending')")
    conn.close()
    ready = Barrier(8)

    def upgrade(index):
        store = SqliteStore()
        ready.wait(timeout=5)
        if index % 2:
            store.insert(str(index), 'local', 'test', 'upload', {})
        with store.database() as connection:
            assert connection.execute("SELECT run_token FROM jobs WHERE id = 'old'").fetchone()[0] == ''

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(upgrade, range(8)))
    assert SqliteStore().count_open('local') == 5
