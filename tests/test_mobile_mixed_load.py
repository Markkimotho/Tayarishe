"""Bounded synthetic workload. Only run against the disposable test database."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from math import ceil
import os
from time import monotonic, process_time, sleep

from fastapi.testclient import TestClient
from prometheus_client import generate_latest
import pytest

from app import db
from app.api import app
from app.config import get_base_settings
from app.diagnostics import HTTP_REQUESTS


@pytest.mark.parametrize('backend', ['files', 'postgres'])
def test_concurrent_mobile_deck_cycle(backend, request, monkeypatch, tmp_path):
    cycles = int(os.getenv('MOBILE_SOAK_CYCLES', '2'))
    assert 1 <= cycles <= 60
    if backend == 'postgres':
        request.getfixturevalue('pg')
    settings = get_base_settings()
    monkeypatch.setattr(settings, 'storage_backend', backend)
    monkeypatch.setattr(settings, 'flashcards_dir', str(tmp_path / 'decks'))
    monkeypatch.setattr(settings, 'profiles_dir', str(tmp_path / 'profiles'))
    monkeypatch.setattr(settings, 'coach_db', str(tmp_path / 'coach.sqlite3'))
    monkeypatch.setattr(settings, 'auth_enabled', True)
    monkeypatch.setattr(settings, 'auth_mode', 'tokens')
    users = [f'synthetic-mobile-{i}' for i in range(8)]
    monkeypatch.setattr(settings, 'auth_tokens', {
        sha256(user.encode()).hexdigest(): dict(workspace=user, role='editor') for user in users})
    start, cpu = monotonic(), process_time()
    reads, writes = [], []
    with TestClient(app) as client, ThreadPoolExecutor(max_workers=8) as pool:
        def cycle(user):
            samples = []
            def send(method, path, **kwargs):
                before = monotonic()
                response = client.request(method, '/api/' + path, headers={'Authorization': 'Bearer ' + user}, **kwargs)
                elapsed = monotonic() - before
                assert response.status_code == 200, (method, response.status_code)
                assert elapsed < 5, 'Stop workload on a five-second stall'
                samples.append((method, elapsed))
                return response.json()

            send('GET', 'profile')
            send('GET', 'coach/history?learner=me')
            send('GET', 'kb/jobs')
            deck = send('POST', 'flashcards', json={'name': user})
            path = 'flashcards/' + deck['id']
            send('POST', path + '/cards', json={'front': user, 'back': 'Synthetic only'})
            visible = send('GET', 'flashcards')['decks']
            assert [(d['name'], d['card_count']) for d in visible] == [(user, 1)]
            assert send('GET', path)['cards'][0]['front'] == user
            assert send('DELETE', path)['cleared']
            assert send('GET', 'flashcards')['decks'] == []
            return samples

        for index in range(cycles):
            if index and cycles > 2:
                sleep(20)
            for samples in pool.map(cycle, users):
                for method, elapsed in samples:
                    (reads if method == 'GET' else writes).append(elapsed)
            if backend == 'postgres':
                stats = db._ensure().get_stats()
                assert not stats.get('requests_waiting') and not stats.get('requests_errors')
            assert monotonic() - start < 30 * cycles + 5
    assert len(reads) == 48 * cycles and len(writes) == 24 * cycles
    assert all('workspace' not in sample.labels for metric in HTTP_REQUESTS.collect() for sample in metric.samples)
    size = len(generate_latest())
    assert size < 2_000_000
    read, write = [sorted(samples)[ceil(.95 * len(samples)) - 1] for samples in (reads, writes)]
    print(f'{backend} 8 clients, {len(reads)} reads, {len(writes)} writes, p95 {read*1000:.1f}/{write*1000:.1f} ms, '
          f'{process_time()-cpu:.2f} CPU seconds, {size} metrics bytes')
    assert read < 1 and write < 2
