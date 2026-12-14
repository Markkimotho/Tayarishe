"""Repeatable in-process read burst with a disposable database. No remote requests."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from time import perf_counter

from fastapi.testclient import TestClient

from app.api import app
from app.config import get_base_settings
from app.diagnostics import HTTP_REQUESTS
from app.profile import LearnerProfile, save


def test_concurrent_mobile_reads_keep_profiles_separate_and_labels_bounded(pg, monkeypatch):
    settings = get_base_settings()
    monkeypatch.setattr(settings, 'storage_backend', 'postgres')
    monkeypatch.setattr(settings, 'auth_enabled', True)
    monkeypatch.setattr(settings, 'auth_mode', 'tokens')
    users = [f'load-{i}' for i in range(8)]
    monkeypatch.setattr(settings, 'auth_tokens', {
        sha256(user.encode()).hexdigest(): dict(workspace=user, role='editor') for user in users})
    for user in users:
        save(LearnerProfile(display_name=user), user)
    paths = ('/api/profile', '/api/coach/history?learner=me', '/api/kb/jobs', '/api/flashcards')
    with TestClient(app) as client:
        def read(user):
            samples = []
            for path in paths:
                started = perf_counter()
                response = client.get(path, headers={'Authorization': 'Bearer ' + user})
                samples.append(perf_counter() - started)
                assert response.status_code == 200
                if path == '/api/profile':
                    assert response.json()['display_name'] == user
            return samples

        with ThreadPoolExecutor(max_workers=len(users)) as pool:
            times = sorted(t for batch in pool.map(read, users * 4) for t in batch)
    assert len(times) == 128
    assert all('workspace' not in s.labels for m in HTTP_REQUESTS.collect() for s in m.samples)
    print(f'128 local PostgreSQL reads, eight clients, p95 {times[121] * 1000:.1f} ms')
