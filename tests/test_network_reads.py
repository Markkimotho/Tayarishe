"""Opt-in TCP read exercise with a real uvicorn process and disposable database."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
import secrets
import socket
import subprocess
import sys
from time import monotonic, sleep

import httpx
import pytest

from app.profile import LearnerProfile, save
from app.config import get_base_settings
from tests.support.pg import URL


@pytest.mark.skipif(os.getenv('RUN_NETWORK_READS') != '1', reason='opt-in local performance rehearsal')
def test_staged_reads(pg, monkeypatch):
    monkeypatch.setattr(get_base_settings(), 'storage_backend', 'postgres')
    users = {f'reader-{n}': secrets.token_hex(24) for n in range(16)}
    for name in users:
        save(LearnerProfile(display_name=name), name)
    credentials = {hashlib.sha256(key.encode()).hexdigest(): dict(workspace=name, role='reader')
                   for name, key in users.items()}
    env = dict(os.environ, AUTH_ENABLED='true', AUTH_MODE='tokens', AUTH_TOKENS=json.dumps(credentials),
               STORAGE_BACKEND='postgres', DATABASE_URL=URL, EMBEDDED_WORKER='false', BILLING_ENABLED='false')
    with socket.socket() as listener:
        listener.bind(('127.0.0.1', 0))
        origin = 'http://127.0.0.1:%d' % listener.getsockname()[1]
        with subprocess.Popen([sys.executable,'-m','uvicorn','app.api:app','--fd',str(listener.fileno()),
                               '--no-access-log','--log-level','warning'], pass_fds=(listener.fileno(),),
                              env=env, stdout=subprocess.DEVNULL) as server:
            try:
                with httpx.Client(base_url=origin, trust_env=False, timeout=10) as client:
                    deadline = monotonic() + 60
                    while monotonic() < deadline and server.poll() is None:
                        try:
                            if client.get('/health/live', timeout=1).is_success:
                                break
                        except httpx.HTTPError:
                            sleep(.1)
                    else:
                        pytest.fail('Server failed to start')

                    def cycle(user):
                        durations = []
                        for path in ('/api/profile','/api/coach/history?learner=me','/api/kb/jobs','/api/flashcards'):
                            start = monotonic()
                            response = client.get(path, headers={'Authorization': 'Bearer ' + users[user]})
                            durations.append((monotonic()-start)*1000)
                            assert response.status_code == 200
                            if path == '/api/profile':
                                assert response.json()['display_name'] == user
                        return durations

                    for n in (1, 4, 8, 16):
                        with ThreadPoolExecutor(max_workers=n) as workers:
                            samples = sorted(t for cycle_times in workers.map(cycle, list(users)[:n] * 10)
                                             for t in cycle_times)
                        assert len(samples) == n * 40
                        print(f'{n} clients, {len(samples)} reads, p95={samples[len(samples)*95//100-1]:.1f}ms, max={max(samples):.1f}ms')
            finally:
                server.terminate()
                try:
                    server.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    server.kill()
