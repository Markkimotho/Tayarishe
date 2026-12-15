from unittest.mock import patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.api import app
from app.config import get_settings
from app.model_catalog import catalogue, require_model

client = TestClient(app)


def test_catalogue_merges_installed_and_configured():
    items = catalogue({'custom:local', 'mistral:latest'})
    by_id = {m['id']: m for m in items}
    assert by_id['custom:local']['installed']
    assert by_id['custom:local']['tools'] is None
    assert by_id['mistral']['installed']
    assert get_settings().glm_model in by_id
    assert get_settings().deepseek_model in by_id


@pytest.mark.parametrize('model', ['glm4:9b', 'deepseek-r1:7b'])
@pytest.mark.parametrize('route,body,target', [
    ('/api/chat/stream', {'question': 'hi'}, 'app.api.lcel_chain.stream'),
    ('/api/code-chat/stream', {'message': 'hi'}, 'app.api.code_assistant.stream_code_assistant'),
    ('/api/agent/stream', {'message': 'hi'}, 'app.api.quiz_agent.stream_agent'),
    ('/api/quiz/generate', {'topic': 'physics'}, 'app.api.generate_questions'),
    ('/api/flashcards/generate', {'topic': 'physics'}, 'app.api.fc.generate_deck'),
])
def test_exact_model_reaches_each_engine(model, route, body, target):
    value = dict(id='d', name='Physics', cards=[]) if 'flashcards' in route else []
    if route == '/api/quiz/generate':
        value = [dict(question='Energy?', type='true_false', correct=True)]
    with patch('app.model_catalog.get_installed_models', return_value={model}), \
         patch(target, return_value=value) as engine:
        r = client.post(route, json={**body, 'model': model})
    assert r.status_code == 200, r.text
    assert engine.call_args.kwargs.get('model') == model


def test_missing_model_preflight():
    with patch('app.model_catalog.get_installed_models', return_value=set()), \
         patch('app.api.lcel_chain.stream') as engine:
        r = client.post('/api/chat/stream', json=dict(question='hi', model='missing:7b'))
    assert r.status_code == 409
    assert 'Pull' in r.json()['detail']
    engine.assert_not_called()


def test_latest_alias():
    with patch('app.model_catalog.get_installed_models', return_value={'mistral:latest'}):
        assert require_model('mistral') == 'mistral'


def test_large_models_are_opt_in_and_custom_models_have_no_guessed_requirements():
    from app.analysis import get_chat_models
    from app.model_profiles import ADVANCED

    items = {m['id']: m for m in catalogue({'custom', 'qwen3:32b'})}
    assert set(ADVANCED).isdisjoint(get_chat_models())
    assert all(items[m]['pullable'] and items[m]['local_reference']['tag'] == m for m in ADVANCED)
    assert items['qwen3:32b']['installed']
    assert items['qwen3:235b']['availability'] == 'downloadable'
    assert items['qwen3:235b']['local_reference'] == dict(tag='qwen3:235b', parameters='235B',
                                                          download_gb=142, memory_gb=192)
    assert items['custom']['local_reference'] is None
    assert items['custom']['cost'] == {'status': 'local'}
    with patch('app.model_catalog.get_installed_models', return_value={'qwen3:32b'}):
        assert require_model('qwen3:32b') == 'qwen3:32b'
        with pytest.raises(HTTPException) as exc:
            require_model('qwen3:235b')
        assert exc.value.status_code == 409
