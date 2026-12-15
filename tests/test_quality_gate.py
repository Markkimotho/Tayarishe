from scripts.quality_gate import run, evidence


def test_versioned_golden_contract():
    report = run()
    assert report['passed'] and report['dataset_version'] == '1.0'
    assert report['mode'] == 'offline-contract'
    assert report['prompt_version'] == 'study-v5'
    assert len(report['prompt_sha256']) == 64


def test_bad_citations_and_hallucinations_fail():
    case = dict(source='science.txt', terms=['6'], forbidden=['6 joules'])
    assert evidence(case, '6 joules (madeup.txt)', ['science.txt']) == dict(citation=False, grounded=False)
    assert evidence(case, '6 N (science.txt)', ['science.txt']) == dict(citation=True, grounded=True)


def test_live_ollama_gate_reaches_guarded_chat_and_rejects_insufficient_output(monkeypatch):
    from unittest.mock import Mock
    from app.config import get_settings
    from langchain_core.embeddings import DeterministicFakeEmbedding

    settings = get_settings()
    monkeypatch.setattr(settings, 'inference_backend', 'ollama')
    monkeypatch.setattr(settings, 'ollama_embedding_model', 'test-embed')
    tags = {'models': [dict(name='test:1', digest='chat-id'), dict(name='test-embed:latest', digest='embed-id')]}
    monkeypatch.setattr('httpx.get', lambda url, **kw: Mock(json=lambda: tags if url.endswith('tags') else {}))
    monkeypatch.setattr('app.embeddings.get_embeddings', lambda: DeterministicFakeEmbedding(size=16))
    factory = Mock()
    from app.safety import SafetyError
    factory.return_value.invoke.side_effect = [SafetyError('sensitive example'), *[Mock(content='No evidence') for _ in range(3)]]
    monkeypatch.setattr('app.llm.chat_model', factory)
    from app.generation import GenerationFailed
    quiz = Mock(side_effect=GenerationFailed())
    cards = Mock(return_value=[dict(front='Unverified', back='A plausible answer')] * 3)
    monkeypatch.setattr('app.quiz.generate_questions', quiz)
    monkeypatch.setattr('app.flashcards.generate_cards', cards)
    result = run(live=True, model='test:1')
    assert result['model_digest'] == 'chat-id' and result['embedding_digest'] == 'embed-id'
    factory.assert_called_once_with(model='test:1', temperature=0)
    assert factory.return_value.invoke.call_count == len(result['cases']) == 4
    for generate in (quiz, cards):
        generate.assert_called_once_with('binary search', n=3, model='test:1', strict=True)
    assert result['quiz_validity'] == result['flashcard_validity'] == 0
    assert result['errors'] == {'force-units': 'SafetyError', 'quiz': 'GenerationFailed'}
    assert 'sensitive example' not in str(result)
    assert not result['passed']


def test_local_model_gate_never_calls_a_configured_gateway(monkeypatch):
    import pytest
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), 'inference_backend', 'gateway')
    monkeypatch.setattr('httpx.get', lambda *a, **kw: pytest.fail('Unexpected provider call'))
    with pytest.raises(ValueError, match='Ollama'):
        run(live=True, model='test:1')


def test_live_gate_requires_the_exact_embedding_tag_before_inference(monkeypatch):
    import pytest
    from unittest.mock import Mock
    from app.config import get_settings

    settings = get_settings()
    monkeypatch.setattr(settings, 'inference_backend', 'ollama')
    monkeypatch.setattr(settings, 'ollama_embedding_model', 'embed:required')
    tags = {'models': [dict(name='test:1', digest='chat'), dict(name='embed:other', digest='other')]}
    monkeypatch.setattr('httpx.get', lambda url, **kw: Mock(json=lambda: tags if url.endswith('tags') else {}))
    monkeypatch.setattr('app.embeddings.get_embeddings', lambda: pytest.fail('Unexpected embedding call'))
    with pytest.raises(RuntimeError, match='embedding model'):
        run(live=True, model='test:1')
