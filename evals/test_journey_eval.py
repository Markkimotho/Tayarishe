"""Synthetic mobile API journeys using the real parser, worker, retriever and provider."""
import pytest
from fastapi.testclient import TestClient

from app.api import app
from app.config import get_settings
from scripts.technical_retrieval import _upload

pytestmark = pytest.mark.eval
ROOT = '/api/coach/sessions'
OWNER = {'learner': 'synthetic-mobile'}
SOURCE = 'synthetic-algorithms.pdf'
NOTES = ('Binary search requires sorted input. Each comparison eliminates half the remaining range. '
         'With 16 elements, four halvings leave one candidate. Worst-case search takes O(log n) comparisons.')


@pytest.fixture(scope='module')
def uploaded():
    settings = get_settings()
    if settings.storage_backend != 'files' or settings.billing_enabled or settings.auth_mode != 'tokens':
        pytest.fail('Run journeys in a disposable files workspace without account billing.')
    _upload(SOURCE, [NOTES])


def start(client, model, mode, topic='Binary search'):
    return client.post(ROOT, json=dict(**OWNER, topic=topic, model=model, mode=mode, n=2,
                       minutes=5 if mode == 'exam' else 0, question_type='free_response',
                       evidence='notes', source=SOURCE, supports_drawing=False))


def submit(client, state, text):
    assert not {'answer', 'quote', 'citation', 'explanation'} & state['question'].keys()
    assert not state['question'].get('drawing_required')
    response = client.post(f"{ROOT}/{state['id']}/answers", json=dict(
        **OWNER, answer=text, confidence=4, index=state['index'], revision=state['revision']))
    assert response.status_code == 200, f'Answer failed ({response.status_code})'
    return response.json()


def resume(state):
    response = TestClient(app).get(f"{ROOT}/{state['id']}", params=OWNER)
    assert response.status_code == 200
    saved = response.json()
    for field in ('index', 'revision', 'question', 'answers', 'done', 'model', 'deadline'):
        assert saved[field] == state[field]
    return saved


def test_unsupported_notes(uploaded, chat_model):
    response = start(TestClient(app), chat_model, 'exam', topic='Medieval cathedral architecture')
    assert response.status_code == 422 and 'No matching indexed notes' in response.text


def test_notes_exam(uploaded, chat_model):
    client = TestClient(app)
    response = start(client, chat_model, 'exam')
    assert response.status_code == 200
    state = response.json()
    assert state['deadline'] and state['grounding'] == 'documents' and state['model'] == chat_model
    state = submit(client, state, '16 / 2 / 2 / 2 / 2 = 1. The sorted range halves, giving logarithmic search.')
    assert not state['done'] and state['answers'] == [] and state['summary'] is None
    state = submit(client, resume(state), 'It requires sorted input to discard the half that cannot contain the target.')
    assert state['done'] and len(state['answers']) == 2
    for answer in resume(state)['answers']:
        assert answer['result']['feedback'] and answer['reference']
        citation = answer['citation']
        assert citation['source'] == SOURCE and citation['quote'] in (NOTES + ' ') * 5


def test_technical_interview(uploaded, chat_model):
    client = TestClient(app)
    response = start(client, chat_model, 'interview')
    assert response.status_code == 200
    initial = response.json()
    state = submit(client, initial, 'I think it also works on unsorted input since each step halves the range.')
    assert state['question'].get('probe') and state['question']['question'] != initial['question']['question']
    assert state['answers'][0]['result']['hint']
    state = submit(client, resume(state), 'Unsorted data can hide a match in the discarded half, invalidating my assumption.')
    for _ in range(2):
        if state['done']:
            break
        state = submit(client, state, 'For sorted input, compare the middle key and retain the only possible half.')
    assert state['done'] and state['base_answered'] == 2 and resume(state)['summary']
