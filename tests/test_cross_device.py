"""Exercise authenticated API payloads with independent tokens from a local signing issuer."""
import hashlib
import json
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app import coach, oidc
from app.api import app
from app.config import get_base_settings
from app.workspace import workspace_id
from tests.support.fake_issuer import FakeIssuer

QUESTIONS = [
    dict(type='mcq', question=q, topic='Units', answer='A', options=dict(A=a, B=b, C='Newton', D='Kelvin'),
         explanation='Use the SI unit.')
    for q, a, b in [('Which unit measures energy?', 'Joule', 'Watt'), ('Which unit measures power?', 'Watt', 'Joule')]
]
START = dict(topic='Physics', n=2, model='test:7b', evidence='general', start_key='device-replay-key-1')


@pytest.fixture(params=['files', 'postgres'])
def hosted(request, tmp_path, monkeypatch):
    if request.param == 'postgres':
        request.getfixturevalue('pg')
    fake = FakeIssuer()
    for name, value in dict(auth_mode='oidc', auth_enabled=True, oidc_issuer=fake.issuer,
                            oidc_audience=fake.audience, oidc_jwks_url=fake.jwks_url, storage_backend=request.param,
                            profiles_dir=str(tmp_path / 'profiles'), coach_db=str(tmp_path / 'coach/db.sqlite3'),
                            flashcards_dir=str(tmp_path / 'cards')).items():
        monkeypatch.setattr(get_base_settings(), name, value)
    oidc.reset_cache()
    with patch('app.model_catalog.get_installed_models', return_value={'test:7b'}), patch('app.coach._get_llm') as llm:
        llm.return_value.invoke.return_value.content = json.dumps(QUESTIONS)
        yield fake, llm.return_value.invoke
    fake.close()
    oidc.reset_cache()


def device(issuer, label, sub='alice'):
    jwt = issuer.sign(sub=sub, jti=label)
    return TestClient(app, headers={'Authorization': f'Bearer {jwt}'})


def test_new_browser_and_phone_share_start_resume_and_review_without_sharing_accounts(hosted):
    issuer, generate = hosted
    web, phone, reset = [device(issuer, d) for d in ['web', 'phone', 'new-browser']]
    other = device(issuer, 'web', sub='bob')
    path = '/api/coach/sessions'
    first = web.post(path, json=dict(START, learner='browser-uuid'))
    assert first.status_code == 200, first.text
    sid = first.json()['id']
    retry = phone.post(path, json=dict(START, learner='me'))
    assert retry.json()['id'] == sid
    assert generate.call_count == 1
    assert phone.post(path, json=dict(START, learner='me', topic='Geography')).status_code == 409
    url = f'{path}/{sid}'
    assert phone.post(url + '/answers', json=dict(learner='me', answer='B', index=0, confidence=2)).status_code == 200
    assert reset.get(url + '?learner=fresh-browser').json()['index'] == 1
    assert reset.post(url + '/answers', json=dict(learner='fresh-browser', answer='A', index=1, confidence=3)).json()['done']
    history = web.get('/api/coach/history?learner=browser-uuid').json()
    assert history['sessions'] == [dict(id=sid, topic='Physics', mode='recap', completed=True)]
    assert history['weak_topics'] == ['Units']
    assert phone.get('/api/coach/history?learner=me').json() == history
    assert phone.get(url + '?learner=me').json()['summary']['score'] == 50
    assert other.get(url + '?learner=browser-uuid').status_code == 404
    assert other.get('/api/coach/history?learner=me').json() == dict(sessions=[], weak_topics=[])
    distinct = other.post(path, json=dict(START, learner='browser-uuid')).json()
    assert distinct['id'] != sid
    assert web.get(path + '/' + distinct['id'] + '?learner=me').status_code == 404
    reverse = phone.post(path, json=dict(START, learner='me', start_key='phone-created-key-1')).json()
    assert reset.get(f"{path}/{reverse['id']}?learner=new").json()['id'] == reverse['id']


def test_legacy_start_retry_and_history_stay_in_original_workspace(hosted):
    issuer, generate = hosted
    req = coach.Start(**START, learner='old-device')
    old_id = hashlib.sha256(json.dumps([req.learner, req.start_key]).encode()).hexdigest()
    settings = req.model_dump(mode='json', exclude={'revision_minutes'})
    owner = workspace_id.set(oidc.workspace_for(issuer.issuer, 'alice'))
    try:
        row = coach._generate(req)
        row.update(id=old_id, start_fingerprint=hashlib.sha256(json.dumps(settings, sort_keys=True).encode()).hexdigest())
        with coach.connect() as store:
            store.put(row)
    finally:
        workspace_id.reset(owner)
    web, phone = device(issuer, 'old-browser'), device(issuer, 'mobile')
    assert web.post('/api/coach/sessions', json=dict(START, learner='old-device')).json()['id'] == old_id
    assert generate.call_count == 1
    assert phone.get('/api/coach/history?learner=me').json()['sessions'][0]['id'] == old_id
    assert device(issuer, 'other', 'bob').get(f'/api/coach/sessions/{old_id}?learner=me').status_code == 404
