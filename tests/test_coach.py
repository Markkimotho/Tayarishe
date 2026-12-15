import json
from types import SimpleNamespace
from unittest.mock import Mock, patch

import pytest
from fastapi.testclient import TestClient

from app.api import app
from app.config import get_settings

client = TestClient(app)
QUESTIONS = [dict(type='mcq', question='Which unit measures energy?', topic='Units',
                  answer='A', options=dict(A='Joule', B='Watt', C='Kelvin', D='Newton'),
                  explanation='Energy is measured in joules.'),
             dict(type='free_response', question='Derive the ideal gas law.',
                  topic='Thermodynamics', answer='PV=nRT', explanation='State assumptions.')]


@pytest.fixture(autouse=True)
def local_runtime(tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), 'coach_db', str(tmp_path / 'coach.sqlite3'))
    with patch('app.model_catalog.get_installed_models', return_value={'test:7b'}), \
         patch('app.coach.get_retriever') as retrieval, patch('app.coach._get_llm') as llm:
        retrieval.return_value.invoke.return_value = []
        llm.return_value.invoke.return_value.content = json.dumps(QUESTIONS)
        yield llm, retrieval


def start(**kwargs):
    if kwargs.get('mode') == 'interview':
        with patch('app.coach._get_llm') as llm:
            llm.return_value.invoke.return_value.content = json.dumps([QUESTIONS[1], dict(QUESTIONS[1], question='Explain the assumptions of the ideal gas law.')])
            r = client.post('/api/coach/sessions', json=dict(learner='alice', topic='Physics',
                model='test:7b', n=2, **kwargs))
            assert r.status_code == 200, r.text
            return r.json()
    r = client.post('/api/coach/sessions', json=dict(learner='alice', topic='Physics',
        model='test:7b', n=2, **kwargs))
    assert r.status_code == 200, r.text
    return r.json()


def submit(s, answer='A', index=0):
    return client.post(f"/api/coach/sessions/{s['id']}/answers", json=dict(
        learner='alice', index=index, answer=answer, confidence=2))


@pytest.mark.parametrize('mode', ['recap', 'exam', 'interview', 'review'])
def test_modes_and_no_answer_leak(mode):
    s = start(mode=mode)
    assert s['mode'] == mode
    assert s['grounding'] == 'model-general knowledge'
    assert 'answer' not in s['question']
    assert 'explanation' not in s['question']


def test_resume_duplicate_and_learner_scope():
    s = start()
    r = submit(s)
    assert r.status_code == 200
    assert r.json()['index'] == 1
    assert submit(s).status_code == 409
    assert client.get(f"/api/coach/sessions/{s['id']}?learner=bob").status_code == 404
    assert client.get(f"/api/coach/sessions/{s['id']}?learner=alice").json()['index'] == 1


def test_result_breakdown_and_weak_review(local_runtime):
    s = start()
    submit(s, answer='B')
    evaluation = dict(score=80, is_correct=True, feedback='Good reasoning', key_missed=[], hint='Check units')
    with patch('app.coach.validate_answer', return_value=evaluation):
        result = submit(s, answer='PV=nRT', index=1).json()
    assert result['done']
    assert result['summary']['score'] == 40
    assert result['summary']['weak'][0]['topic'] == 'Units'
    assert result['summary']['next_actions']
    assert client.get('/api/coach/history?learner=alice').json()['weak_topics'] == ['Units']
    review = start(mode='review')
    assert review['topic'] == 'Units'


def test_server_enforces_expiry():
    s = start(mode='exam', minutes=1)
    with patch('app.coach.time.time', return_value=s['deadline'] + 1):
        assert submit(s).status_code == 409
        result = client.get(f"/api/coach/sessions/{s['id']}?learner=alice").json()
    assert result['done'] and result['summary']['score'] == 0


def test_interview_followup(local_runtime):
    s = start(mode='interview')
    llm, _ = local_runtime
    llm.return_value.invoke.return_value.content = json.dumps(dict(QUESTIONS[1], question='How would you test whether the assumptions hold?'))
    with patch('app.coach.validate_answer', return_value=dict(score=60, is_correct=False,
            feedback='Explain assumptions.', key_missed=['Assumptions'], hint='Review the gas model.')):
        result = submit(s).json()
    assert result['total'] == 3
    assert result['question']['type'] == 'free_response'


def test_failed_grading_preserves_question():
    s = start()
    with patch('app.coach.validate_answer', return_value=dict(
            feedback='Could not grade answer: offline', score=0)):
        assert submit(s).status_code == 502
    assert client.get(f"/api/coach/sessions/{s['id']}?learner=alice").json()['index'] == 0


def test_generation_rejects_invalid_options(local_runtime):
    llm, _ = local_runtime
    llm.return_value.invoke.return_value.content = json.dumps([
        dict(QUESTIONS[0], options={'A': 'only one'}), QUESTIONS[1]])
    assert client.post('/api/coach/sessions', json=dict(
        learner='alice', topic='x', model='test:7b')).status_code == 502


def test_grounding_has_actual_sources(local_runtime):
    _, retrieval = local_runtime
    retrieval.return_value.invoke.return_value = [SimpleNamespace(
        metadata=dict(source='physics.pdf', page=2), page_content='Energy is measured in joules.')]
    s = start()
    assert s['grounding'] == 'documents'
    assert s['sources'] == [dict(source='physics.pdf', page=2)]


def test_recap_adapts_next_question_after_misconception(local_runtime):
    s = start()
    llm, _ = local_runtime
    llm.return_value.invoke.return_value.content = json.dumps(dict(
        QUESTIONS[1], topic='Units', question='Recall the unit of force.'))
    result = submit(s, answer='B').json()
    assert result['question']['adaptive']
    assert result['question']['topic'] == 'Units'
    assert result['total'] == 2


def test_generation_retries_truncated_json_without_leaking_it(local_runtime):
    llm, _ = local_runtime
    llm.return_value.invoke.side_effect = [
        SimpleNamespace(content='[{"question":"PRIVATE STUDY TEXT', response_metadata={'done_reason': 'length'}),
        SimpleNamespace(content=json.dumps({'questions': QUESTIONS}), response_metadata={}),
    ]
    assert start()['total'] == 2
    assert llm.return_value.invoke.call_count == 2


def test_generation_uses_small_batches_and_preserves_exact_count(local_runtime):
    llm, _ = local_runtime
    llm.return_value.invoke.side_effect = [SimpleNamespace(content=json.dumps({'questions': batch}), response_metadata={})
        for batch in [QUESTIONS, [dict(q, question=q['question'] + ' Again?') for q in QUESTIONS],
                      [dict(QUESTIONS[0], question='Which unit measures work?')]]]
    response = client.post('/api/coach/sessions', json=dict(learner='alice', topic='Physics', model='test:7b', n=5))
    assert response.status_code == 200, response.text
    assert response.json()['total'] == 5
    assert llm.return_value.invoke.call_count == 3
    assert 'response_format' in llm.call_args.kwargs


def test_failed_generation_is_actionable_and_does_not_save_partial_session(local_runtime):
    llm, _ = local_runtime
    llm.return_value.invoke.return_value.content = '[{"question":"PRIVATE STUDY TEXT'
    response = client.post('/api/coach/sessions', json=dict(learner='alice', topic='Physics', model='test:7b', n=5))
    assert response.status_code == 502
    assert 'PRIVATE' not in response.text
    assert 'fewer questions' in response.json()['detail']
    assert client.get('/api/coach/history?learner=alice').json()['sessions'] == []
    assert llm.return_value.invoke.call_count == 2


def test_requested_format_is_enforced_by_schema_and_prompt(local_runtime):
    llm, _ = local_runtime
    llm.return_value.invoke.return_value.content = json.dumps([
        QUESTIONS[0], dict(QUESTIONS[0], question='Which unit measures work?')])
    response = client.post('/api/coach/sessions', json=dict(learner='alice', topic='Physics',
        model='test:7b', n=2, question_type='mcq'))
    assert response.status_code == 200
    schema = llm.call_args.kwargs['response_format']['$defs']['Question']['properties']
    assert schema['type']['enum'] == ['mcq']
    assert schema['answer']['enum'] == list('ABCD')
    assert schema['options']['required'] == list('ABCD')
    prompt = llm.return_value.invoke.call_args.args[0][0].content
    assert '"question_type": "mcq"' in prompt
    assert 'For mixed use' not in prompt


def test_saved_profile_and_evidence_follow_the_learner_into_grading(local_runtime):
    _, retrieval = local_runtime
    retrieval.return_value.invoke.return_value = [SimpleNamespace(
        metadata=dict(source='physics.pdf', page=1), page_content='F=ma; force is measured in newtons.')]
    session = start(profile={'discipline': 'physics', 'level': 'advanced', 'notation': 'SI units'})
    with patch('app.coach.validate_answer', return_value=dict(
            score=80, feedback='Correct method.', key_missed=[], hint='Check the units.')) as grade:
        assert submit(session).status_code == 200
    assert grade.call_args.kwargs['profile'].discipline == 'physics'
    assert grade.call_args.kwargs['profile'].notation == 'SI units'
    assert 'F=ma' in grade.call_args.kwargs['evidence_context']


def test_notes_request_does_not_fall_back(local_runtime):
    llm, retrieval = local_runtime
    params = dict(learner='alice', topic='Physics', model='test:7b', n=2, evidence='notes')
    assert client.post('/api/coach/sessions', json=params).status_code == 422
    retrieval.return_value.invoke.side_effect = RuntimeError('unavailable')
    assert client.post('/api/coach/sessions', json=params).status_code == 503
    llm.return_value.invoke.assert_not_called()
    assert start(evidence='general')['grounding'] == 'model-general knowledge'
    assert retrieval.return_value.invoke.call_count == 2


def test_timed_exam_withholds_marks_and_gives_pacing_advice():
    exam = start(mode='exam', minutes=2)
    after = submit(exam).json()
    assert after['answers'] == [] and after['index'] == 1 and not after['summary']
    with patch('app.coach.time.time', return_value=after['deadline'] + 1):
        final = client.get(f"/api/coach/sessions/{exam['id']}?learner=alice").json()
    assert final['done'] and len(final['answers']) == 1
    assert final['summary']['score'] == 50
    assert final['summary']['unanswered'] == 1
    assert 'higher difficulty' not in repr(final['summary']['next_actions'])


def test_strict_coach_verifies_each_excerpt_and_reveals_it_only_after_answering(local_runtime):
    llm, retrieval = local_runtime
    quote = 'Energy is measured in joules.'
    retrieval.return_value.invoke.return_value = [SimpleNamespace(
        metadata=dict(source='physics.pdf', page=2), page_content=quote + ' For an ideal gas PV=nRT.')]
    request = dict(learner='alice', topic='Physics', model='test:7b', n=2, evidence='notes')
    llm.return_value.invoke.return_value.content = json.dumps([dict(q, quote='An invented passage.') for q in QUESTIONS])
    assert client.post('/api/coach/sessions', json=request).status_code == 502
    llm.return_value.invoke.return_value.content = json.dumps([
        dict(QUESTIONS[0], quote=quote), dict(QUESTIONS[1], quote='For an ideal gas PV=nRT.')])
    state = start(evidence='notes')
    assert 'quote' not in state['question'] and 'citation' not in state['question']
    answer = submit(state).json()['answers'][0]
    assert answer['citation'] == dict(source='physics.pdf', page=2, quote=quote)


def test_active_exam_cannot_leak_through_history_or_review():
    s = start(mode='exam', minutes=1)
    state = submit(s, 'B').json()
    history = '/api/coach/history?learner=alice'
    assert client.get(history).json()['weak_topics'] == []
    assert start(mode='review')['topic'] == 'Physics'
    with patch('app.coach.time.time', return_value=state['deadline'] + 1):
        assert set(client.get(history).json()['weak_topics']) == {'Units', 'Thermodynamics'}
        final = client.get(f"/api/coach/sessions/{s['id']}?learner=alice").json()
    missed = final['summary']['topics'][1]
    assert missed['unanswered'] == 1 and missed['attempts'] == missed['score'] == 0


def test_review_prioritises_recent_performance():
    submit(start(), 'B')
    for _ in range(5):
        submit(start())
    assert client.get('/api/coach/history?learner=alice').json()['weak_topics'] == []


def test_repeated_interview_question_is_disclosed(local_runtime):
    s = start(mode='interview')
    llm, _ = local_runtime
    llm.return_value.invoke.return_value.content = json.dumps(QUESTIONS[1])
    with patch('app.coach.validate_answer', return_value=dict(score=65, feedback='Add assumptions.')):
        result = submit(s, 'PV=nRT').json()
    assert result['total'] == 2 and result['notice'] and result['index'] == 1


def test_early_submission_and_idempotent_correction_cards(tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), 'flashcards_dir', str(tmp_path))
    s = start(mode='exam')
    base = f"/api/coach/sessions/{s['id']}"
    def cards(learner='alice'):
        return client.post(base + '/corrections', json=dict(learner=learner))
    assert cards().status_code == 409
    assert submit(s, 'B').status_code == 200
    assert client.post(base + '/finish', json=dict(learner='alice', index=0)).status_code == 409
    final = client.post(base + '/finish', json=dict(learner='alice', index=1)).json()
    assert final['done'] and final['summary']['skipped'][0]['reference'] == 'PV=nRT'
    assert submit(s, 'anything', 1).status_code == 409
    assert cards('bob').status_code == 404
    deck = cards().json()
    assert deck == cards().json()
    assert len(deck['cards']) == 2 and deck['cards'][0]['back'].startswith('Joule')
    assert len(client.get('/api/flashcards').json()['decks']) == 1


def test_correct_answers_are_never_turned_into_corrections():
    s = start()
    submit(s)
    with patch('app.coach.validate_answer', return_value=dict(score=100, feedback='Great.')):
        assert submit(s, 'PV=nRT', 1).json()['done']
    assert client.post(f"/api/coach/sessions/{s['id']}/corrections", json={'learner':'alice'}).status_code == 422


def test_skip_revisit_and_reject_delayed_answers_without_exposing_the_key():
    state = start(mode='exam', minutes=2)
    path = f"/api/coach/sessions/{state['id']}"
    req = dict(learner='alice', index=0)
    after = client.post(path + '/defer', json=req).json()
    assert after['revision'] == 1 and after['index'] == 0 and after['deadline'] == state['deadline']
    assert after['question']['key'] != state['question']['key'] and not after['answers']
    assert submit(state).status_code == 409
    assert client.post(path + '/defer', json=req).status_code == 409
    assert client.post(path + '/finish', json=req).status_code == 409
    with patch('app.coach.validate_answer', return_value=dict(score=100, feedback='Correct')):
        back = client.post(path + '/answers', json=dict(**req, revision=1, answer='PV=nRT')).json()
    assert back['question'] == state['question'] and not back['answers']
    assert client.post(path + '/defer', json=dict(learner='alice', index=1, revision=1)).status_code == 409
    final = client.post(path + '/answers', json=dict(learner='alice', index=1, revision=1, answer='A')).json()
    assert final['done'] and final['summary']['score'] == 100


def test_interview_reserves_a_probe_for_late_misconceptions(local_runtime):
    llm, _ = local_runtime
    def question(text):
        return dict(QUESTIONS[1], question=text, topic='Concurrency')
    batch = [question('Contrast concurrency and parallelism.'), question('Explain backpressure.'),
             question('What happens to RAM as workers increase?'), question('Diagnose a storage bottleneck.')]
    llm.return_value.invoke.side_effect = [
        SimpleNamespace(content=json.dumps(items)) for items in (
            batch[:2], batch[2:], question('How many cores can one thread occupy?'),
            question('Which memory allocations can workers share?'))]
    state = client.post('/api/coach/sessions', json=dict(learner='alice', topic='Concurrency',
        model='test:7b', n=4, mode='interview')).json()
    with patch('app.coach.validate_answer') as grade:
        for i, text in enumerate(['Tasks overlap.', 'One.', 'Bound the queue.', 'More workers always save RAM.']):
            grade.return_value = dict(score=40 if i == 3 else 90, feedback='Check memory per worker.',
                                     rubric=dict(reasoning=20, accuracy=10, clarity=10))
            state = submit(state, text, index=i).json()
    assert state['planned'] == 4 and state['probes'] == 2
    assert 'memory allocations' in state['question']['question']
    prompt = llm.return_value.invoke.call_args.args[0][0].content
    assert 'More workers always save RAM.' in prompt and 'Bound the queue.' in prompt


def test_final_rubric_reports_only_written_dimensions():
    s = start()
    submit(s)
    with patch('app.coach.validate_answer', return_value=dict(score=75, feedback='Check units.',
               rubric=dict(reasoning=30, accuracy=30, clarity=15))):
        result = submit(s, 'PV=nRT', index=1).json()['summary']
    assert result['dimensions'] == dict(reasoning=30, accuracy=30, clarity=15)
    assert result['graded_written'] == 1


@pytest.mark.parametrize('backend', ['sqlite', 'postgres'])
def test_inflight_exam_cannot_publish_temporary_results(backend, request, monkeypatch, tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event
    from app import coach
    from app.config import get_base_settings

    if backend == 'postgres':
        request.getfixturevalue('pg')
        monkeypatch.setattr(get_base_settings(), 'storage_backend', 'postgres')
    monkeypatch.setattr(get_settings(), 'flashcards_dir', str(tmp_path))
    clock = Mock(return_value=1000)
    monkeypatch.setattr(coach, 'time', SimpleNamespace(time=clock))
    state = start(mode='exam', minutes=1)
    path = f"/api/coach/sessions/{state['id']}"
    arrived, release = Event(), Event()

    def grade(*args, **kwargs):
        arrived.set()
        assert release.wait(15)
        return dict(score=100, feedback='Correct.')

    clock.return_value = 1059
    with patch('app.coach.validate_answer', side_effect=grade) as grader, ThreadPoolExecutor(1) as pool:
        posted = pool.submit(submit, state)
        try:
            assert arrived.wait(10)
            clock.return_value = 1062
            other = TestClient(app)
            before = other.get(path + '?learner=alice').json()
            history = other.get('/api/coach/history?learner=alice').json()
            denied = [other.post(path + '/' + op, json=dict(learner='alice', index=0)).status_code
                      for op in ('finish', 'defer', 'corrections')]
            with patch('app.exports.moderate'), patch('app.exports.guard_model', return_value='test'):
                export = other.post('/api/exports/study', json=dict(session_id=state['id'], learner='alice', kind='answers'))
            assert other.get(path + '?learner=bob').status_code == 404
            duplicate = submit(state)
            conflict = submit(state, 'B')
        finally:
            release.set()
        response = posted.result()
    after = other.get(path + '?learner=alice').json()
    assert not before['done'], (before['summary'], history, denied, export.status_code, after['done'])
    assert before['pending'] and not before['answers'] and not before['summary']
    assert not history['sessions'][0]['completed'] and history['weak_topics'] == []
    assert denied == [409] * 3 and export.status_code == 409
    assert duplicate.status_code == conflict.status_code == 409
    assert grader.call_count == 1
    assert response.status_code == 200 and after['index'] == 1 and not after['done']
    assert after['deadline'] == 1063 and not after['pending']
    assert submit(state).status_code == 409
    clock.return_value = 1063
    assert submit(after, 'PV=nRT', 1).status_code == 409
    final = other.get(path + '?learner=alice').json()
    assert final['done'] and final['summary']['score'] == 50


def test_failed_grade_can_only_retry_the_saved_timed_answer(monkeypatch):
    from app import coach

    clock = Mock(return_value=1000)
    monkeypatch.setattr(coach, 'time', SimpleNamespace(time=clock))
    state = start(mode='exam', minutes=1)
    path = f"/api/coach/sessions/{state['id']}"
    clock.return_value = 1059

    def offline(*args, **kwargs):
        clock.return_value = 1070
        return dict(score=0, feedback='Could not grade answer: offline')

    with patch('app.coach.validate_answer', side_effect=offline):
        assert submit(state).status_code == 502
    restarted = TestClient(app).get(path + '?learner=alice').json()
    assert restarted['retry_grade'] == dict(answer='A', confidence=2)
    assert not restarted['done'] and not restarted['answers'] and restarted['index'] == 0
    assert submit(state, 'B').status_code == 409
    assert submit(state).json()['deadline'] == 1071
    assert submit(state).status_code == 409


@pytest.mark.parametrize('deleted', [True, False])
def test_stale_grader_cannot_replace_recovery_or_recreate_session(monkeypatch, deleted):
    from app import coach

    clock = Mock(return_value=1000)
    monkeypatch.setattr(coach, 'time', SimpleNamespace(time=clock))
    state = start(mode='exam', minutes=1)
    path = f"/api/coach/sessions/{state['id']}?learner=alice"

    def delayed(*args, **kwargs):
        clock.return_value += coach.GRADE_LEASE_SECONDS
        if deleted:
            with coach.connect() as db:
                db.conn.execute('DELETE FROM sessions WHERE id=?', (state['id'],))
        else:
            assert client.get(path).json()['retry_grade']['answer'] == 'A'
            assert submit(state, 'B').status_code == 409
            with patch('app.coach.validate_answer', return_value=dict(score=100, feedback='Correct.')):
                assert submit(state).status_code == 200
        return dict(score=0, feedback='Stale result')

    with patch('app.coach.validate_answer', side_effect=delayed):
        assert submit(state).status_code == (404 if deleted else 409)
    if deleted:
        assert client.get(path).status_code == 404
    else:
        clock.return_value += 60
        final = client.get(path).json()
        assert final['summary']['score'] == 50 and len(final['answers']) == 1


@pytest.mark.parametrize('scores,overall,missed,strong', [
    ([], 0, 0, False), ([100], 20, 0, False), ([0] * 5, 0, 5, False),
    ([100, 50], 30, 1, False), ([95] * 5, 95, 0, True),
])
def test_exam_reports_pacing_separately_from_attempted_misses(scores, overall, missed, strong):
    from app.coach import summary
    state = dict(topic='Physics', questions=[QUESTIONS[0]] * 5, deadline=1,
                 answers=[dict(result=dict(score=value)) for value in scores])
    result = summary(state)
    assert result['score'] == overall and result['attempted'] == len(scores)
    assert result['missed'] == missed and result['unanswered'] == result['timed_out'] == 5 - len(scores)
    assert ('higher difficulty' in str(result['next_actions'])) == strong
    if not missed:
        assert not result['weak']
    assert summary(dict(state, finished=True))['timed_out'] == 0


def test_selected_source_never_falls_back_to_another_file_or_general(local_runtime):
    llm, retrieval = local_runtime
    payload = dict(topic='SQL', evidence='notes', source='selected.pdf', learner='alice', model='test:7b')
    assert client.post('/api/coach/sessions', json=payload).status_code == 422
    retrieval.assert_called_once_with(top_k=8, source='selected.pdf')
    assert client.post('/api/coach/sessions', json=dict(payload, evidence='general')).status_code == 422
    llm.assert_not_called()


@pytest.mark.parametrize('answer,confidence,marks,expected', [
    ('Twice the workers always doubles throughput.', 5, (5, 0, 15), 'counterexample'),
    ('Four CPU cores limit runnable work, but I/O may overlap.', 3, (38, 38, 19), 'Change one constraint'),
    ('Memory grows.', 3, (8, 25, 16), 'causal steps'),
    ('A full queue always drops jobs.', 3, (28, 5, 15), 'execution trace'),
    ('It depends on all that stuff.', 3, (30, 30, 4), 'precise prediction'),
])
def test_interview_probes_follow_the_learners_reasoning(local_runtime, answer, confidence, marks, expected):
    llm, _ = local_runtime
    question = dict(QUESTIONS[1], question='How will eight processes perform on four cores?',
                    topic='Worker pools', answer='CPU and I/O limits differ.', explanation='Check the bottleneck.')
    llm.return_value.invoke.side_effect = [
        SimpleNamespace(content=json.dumps([question, dict(question, question='What limits queue growth?')])),
        SimpleNamespace(content=json.dumps(dict(question, question='How would you measure the limiting resource?')))]
    state = client.post('/api/coach/sessions', json=dict(mode='interview', topic='Systems', learner='me',
                        model='test:7b', n=2)).json()
    rubric = dict(zip(('reasoning', 'accuracy', 'clarity'), marks))
    with patch('app.coach.validate_answer', return_value=dict(score=sum(marks), rubric=rubric,
               feedback='State your workload.', hint='Compare CPU time and blocked time.')):
        next_state = client.post(f"/api/coach/sessions/{state['id']}/answers", json=dict(
            index=0, learner='me', answer=answer, confidence=confidence)).json()
    prompt = llm.return_value.invoke.call_args.args[0][0].content
    data = json.loads(prompt.split('<task_data>')[1].split('</task_data>')[0])
    assert expected in data['probe_focus'] and data['student_answer'] == answer
    assert data['dimensions'] == rubric and next_state['question']['probe']
    assert next_state['planned'] == 2 and next_state['base_answered'] == 1


@pytest.mark.parametrize('backend', ['sqlite', 'postgres'])
def test_start_retry_has_one_generation_and_replays_current_progress(backend, request, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event
    from app.config import get_base_settings

    if backend == 'postgres':
        request.getfixturevalue('pg')
        monkeypatch.setattr(get_base_settings(), 'storage_backend', 'postgres')
    path = '/api/coach/sessions'
    body = dict(learner='alice', model='test:7b', topic='Physics', n=2, start_key='a' * 32)
    arrived, release = Event(), Event()

    def generate(*args):
        arrived.set()
        assert release.wait(10)
        return QUESTIONS

    with patch('app.coach.generate_questions', side_effect=generate) as calls, ThreadPoolExecutor(1) as pool:
        first = pool.submit(client.post, path, json=body)
        try:
            assert arrived.wait(5)
            assert client.get('/api/coach/history?learner=alice').json()['sessions'] == []
            assert client.post(path, json=body).status_code == 409
        finally:
            release.set()
        state = first.result().json()
        assert submit(state).status_code == 200
        retried = TestClient(app).post(path, json=body).json()
        assert retried['id'] == state['id'] and retried['index'] == 1
        assert client.post(path, json=dict(body, topic='Chemistry')).status_code == 409
        assert calls.call_count == 1
        assert client.post(path, json=dict(body, learner='bob')).json()['id'] != state['id']


def test_generation_failure_releases_start_key():
    key = 'b' * 32
    with patch('app.coach.generate_questions', side_effect=ValueError('bad')):
        assert client.post('/api/coach/sessions', json=dict(learner='alice', topic='Physics', model='test:7b',
                                                         n=2, start_key=key)).status_code == 502
    assert start(start_key=key)['id'] == start(start_key=key)['id']


def test_superseded_start_cannot_overwrite_retry(monkeypatch):
    from app import coach
    clock = Mock(return_value=1000)
    monkeypatch.setattr(coach, 'time', SimpleNamespace(time=clock))
    body = dict(learner='alice', model='test:7b', topic='Physics', n=2, start_key='c' * 32)
    path = '/api/coach/sessions'

    def stale(*args):
        clock.return_value += coach.START_LEASE_SECONDS + 1
        with patch('app.coach.generate_questions', return_value=QUESTIONS):
            assert client.post(path, json=body).status_code == 200
        return list(reversed(QUESTIONS))

    with patch('app.coach.generate_questions', side_effect=stale):
        assert client.post(path, json=body).status_code == 409
    assert client.post(path, json=body).json()['question']['question'] == QUESTIONS[0]['question']
    assert len(client.get('/api/coach/history?learner=alice').json()['sessions']) == 1


def test_weak_topics_merge_alternate_labels_without_crossing_course_or_complexity():
    from app.coach import _weak_topics

    def attempt(subject, concept, mark):
        return dict(mode='recap', subject=subject, topic=subject,
                    answers=[dict(topic=concept, result=dict(score=mark))])

    sessions = [attempt(' ML ', '  Decision   trees ', 100) for _ in range(5)] + [
        attempt('Machine Learning', 'decision trees', 0),
        attempt('machine learning', 'O(n²)', 0),
        attempt('ML', 'O(n)', 100),
        attempt('Physics', 'Energy', 0),
        attempt('C++', 'Ownership', 20),
        attempt('C#', 'CLR', 20),
        attempt('C', 'Pointers', 0)]
    assert _weak_topics(sessions, 0, 'machine  learning') == ['O(n²)']
    assert _weak_topics(sessions, 0, 'C plus plus') == ['Ownership']
    assert _weak_topics(sessions, 0, 'C sharp') == ['CLR']
    assert _weak_topics(sessions, 0, 'AI') == []
    assert _weak_topics([], 0, 'ML') == []


def test_review_with_selected_notes_only_counts_cited_misses_from_that_source():
    from app.coach import _weak_topics

    session = dict(mode='exam', topic='SQL', finished=True, deadline=0,
                   questions=[{}, {}, {}, dict(topic='Indexes', citation=dict(source='a.pdf')),
                              dict(topic='Locks', citation=dict(source='b.pdf'))],
                   answers=[dict(topic='Joins', citation=dict(source='a.pdf'), result=dict(score=0)),
                            dict(topic='Keys', citation=dict(source='b.pdf'), result=dict(score=0)),
                            dict(topic='Views', result=dict(score=0))])
    assert set(_weak_topics([session], 1, 'Structured Query Language', source='a.pdf')) == {'Indexes', 'Joins'}
    assert _weak_topics([session], 1, 'SQL', source='A.pdf') == []


@pytest.mark.parametrize('minutes', [5, 10, 20])
def test_revision_budget_survives_slow_generation_resume_and_grading_without_leaking_marks(local_runtime, minutes):
    llm, _ = local_runtime
    clock = [1000.]
    def generate(*args, **kwargs):
        clock[0] += 90
        return SimpleNamespace(content=json.dumps(QUESTIONS))

    llm.return_value.invoke.side_effect = generate
    with patch('app.coach.time.time', side_effect=lambda: clock[0]):
        initial = start(mode='exam', minutes=minutes * 4 // 5, revision_minutes=minutes)
        assert initial['deadline'] == 1090 + minutes * 48
        assert initial['revision_plan'] == dict(review_seconds=minutes * 12, average_seconds=None)
        clock[0] += 140
        def grade(*args, **kwargs):
            clock[0] += 12
            return dict(score=0, feedback='Incorrect')
        with patch('app.coach.validate_answer', side_effect=grade):
            assert submit(initial, 'B').status_code == 200
        path = f"/api/coach/sessions/{initial['id']}?learner=alice"
        resumed = client.get(path).json()
        assert resumed['deadline'] == initial['deadline'] + 12
        assert resumed['revision_plan'] == dict(review_seconds=minutes * 12, average_seconds=140)
        assert not resumed['answers'] and not resumed['summary']
        clock[0] = resumed['deadline'] + 1
        final = client.get(path).json()
        assert final['summary']['missed'] == 1 and final['summary']['unanswered'] == 1
        assert final['revision_plan']['review_seconds'] == minutes * 12


def test_inconsistent_revision_budget_fails_before_generation(local_runtime):
    llm, _ = local_runtime
    for mode in ('exam', 'recap'):
        result = client.post('/api/coach/sessions', json=dict(topic='Physics', learner='alice',
                             mode=mode, minutes=5, revision_minutes=5))
        assert result.status_code == 422
    llm.assert_not_called()


@pytest.mark.parametrize('marks,confidence,action', [
    ((5, 10, 12), 5, 'counterexample'),
    ((10, 30, 14), 2, 'causal steps'),
    ((35, 8, 14), 2, 'execution trace'),
    ((35, 36, 4), 2, 'observable outcome'),
    ((40, 36, 19), 4, 'constraint'),
])
def test_interview_missing_hint_gives_a_dimension_specific_retry(local_runtime, marks, confidence, action):
    llm, _ = local_runtime
    session = start(mode='interview')
    llm.return_value.invoke.return_value.content = json.dumps(dict(QUESTIONS[1], question='What if volume doubles?'))
    rubric = dict(zip(('reasoning', 'accuracy', 'clarity'), marks))
    with patch('app.coach.validate_answer', return_value=dict(score=sum(marks), rubric=rubric,
               feedback='Check your assumptions.', hint='   ')):
        result = client.post(f"/api/coach/sessions/{session['id']}/answers", json=dict(
            index=0, learner='alice', answer='At fixed temperature and pressure.', confidence=confidence)).json()
    assert action in result['answers'][0]['result']['hint']
    assert result['answers'][0]['result']['score'] == sum(marks)
    assert 'PV=nRT' not in result['answers'][0]['result']['hint']


def test_interview_probe_cannot_smuggle_answers_in_choices(local_runtime):
    llm, _ = local_runtime
    session = start(mode='interview')
    llm.return_value.invoke.return_value.content = json.dumps(dict(
        QUESTIONS[1], question='What if volume doubles?', options={'A': 'The secret reference'}))
    with patch('app.coach.validate_answer', return_value=dict(score=45, feedback='Check temperature.')):
        result = submit(session, 'The pressure changes.').json()
    assert len(result['answers']) == 1 and result['answers'][0]['result']['score'] == 45
    assert result['total'] == 2 and 'original set' in result['notice']
    assert 'secret reference' not in str(result)


def test_interview_rejects_instruction_echo_before_save_and_allows_retry(local_runtime):
    llm, _ = local_runtime
    body = dict(model='test:7b', learner='alice', mode='interview', topic='Binary search', n=2,
                start_key='interview-recovery')
    question = dict(QUESTIONS[1], topic='Binary search')
    echoed = [dict(question, question=text) for text in (
        'Write exactly count distinct practice questions.',
        'Cover the objectives without repeating already_covered questions.')]
    llm.return_value.invoke.return_value.content = json.dumps(echoed)
    assert client.post('/api/coach/sessions', json=body).status_code == 502
    assert llm.return_value.invoke.call_count == 2
    assert not client.get('/api/coach/history?learner=alice').json()['sessions']
    valid = [dict(question, question=text, answer='Compare the middle key and discard half.') for text in (
        'Explain how binary search narrows its interval.', 'What happens with duplicate keys?')]
    llm.return_value.invoke.side_effect = [SimpleNamespace(content=json.dumps(batch)) for batch in (echoed, valid)]
    recovered = client.post('/api/coach/sessions', json=body)
    assert recovered.status_code == 200
    assert recovered.json()['question']['question'] == valid[0]['question']
    assert len(client.get('/api/coach/history?learner=alice').json()['sessions']) == 1


def test_interview_discards_formatted_instruction_probe_without_losing_grade(local_runtime):
    llm, _ = local_runtime
    session = start(mode='interview')
    echo = '1. **Anchor IT** in a specific claim\n from student_answer!'
    llm.return_value.invoke.return_value.content = json.dumps(dict(QUESTIONS[1], question=echo))
    with patch('app.coach.validate_answer', return_value=dict(score=45, feedback='Check temperature.')):
        result = submit(session, 'The pressure changes.').json()
    assert result['answers'][0]['result']['score'] == 45
    assert result['total'] == 2 and 'original set' in result['notice']
    assert 'student_answer' not in str(result)


def test_unavailable_optional_probe_never_releases_unchecked_content_or_loses_valid_grade(local_runtime):
    from app.safety import SafetyError
    session = start(mode='interview')
    llm, _ = local_runtime
    llm.return_value.invoke.side_effect = SafetyError('Unreleased probe')
    with patch('app.coach.validate_answer', return_value=dict(score=72, feedback='Explain why.')):
        result = submit(session, 'Start with the assumptions.').json()
    assert result['index'] == 1 and result['probes'] == 0
    assert result['answers'][0]['result']['score'] == 72
    assert 'Unreleased probe' not in str(result)
    assert 'graded' in result['notice']
    with patch('app.coach.validate_answer', side_effect=SafetyError('Unchecked grade')):
        assert submit(session, 'second', 1).status_code == 422
    resumed = client.get(f"/api/coach/sessions/{session['id']}?learner=alice").json()
    assert resumed['index'] == 1 and not resumed['pending']


def test_disputed_answers_excluded_from_marks_history_and_new_correction_cards(tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), 'flashcards_dir', str(tmp_path))
    session = start(mode='exam')
    base = f"/api/coach/sessions/{session['id']}"
    flag = dict(index=0, learner='alice', disputed=True)
    submit(session, 'B')
    assert client.post(base + '/dispute', json=flag).status_code == 409
    with patch('app.coach.validate_answer', return_value=dict(score=90, feedback='Great.')):
        done = submit(session, 'PV=nRT', 1).json()
    assert done['summary']['score'] == 45
    assert 'Watt' in done['answers'][0]['result']['feedback']
    assert 'Joule' in done['answers'][0]['result']['feedback']
    assert client.post(base + '/dispute', json=dict(flag, learner='bob')).status_code == 404
    assert client.post(base + '/dispute', json=dict(flag, index=2)).status_code == 422
    for _ in range(2):
        state = client.post(base + '/dispute', json=flag).json()
        assert state['summary']['score'] == 90 and state['summary']['attempted'] == 1
        assert state['disputed'] == [0] and state['summary']['missed'] == 0
        assert len(state['answers']) == 2
    assert client.get('/api/coach/history?learner=alice').json()['weak_topics'] == []
    assert client.post(base + '/corrections', json={'learner': 'alice'}).status_code == 422
    empty = client.post(base + '/dispute', json=dict(flag, index=1)).json()
    assert empty['summary']['scored'] == 0 and empty['summary']['topics'] == []
    assert 'higher' not in str(empty['summary']['next_actions'])
    restored = client.post(base + '/dispute', json=dict(flag, disputed=False)).json()
    assert restored['summary']['attempted'] == 1 and restored['summary']['missed'] == 1
    assert client.get('/api/coach/history?learner=alice').json()['weak_topics'] == ['Units']


def test_elapsed_budget_prevents_repair_and_never_saves_an_incomplete_exam(local_runtime):
    llm, _ = local_runtime
    llm.return_value.invoke.return_value.content = 'invalid'
    with patch('app.generation.monotonic', side_effect=[0, 1, 1000]):
        response = client.post('/api/coach/sessions', json=dict(mode='exam', learner='alice', topic='Physics', model='test:7b', n=5))
    assert response.status_code == 502 and llm.return_value.invoke.call_count == 1
    assert client.get('/api/coach/history?learner=alice').json()['sessions'] == []


def test_unsupported_quote_repaired_before_saving_any_question(local_runtime):
    llm, retrieval = local_runtime
    one, two = 'Energy is measured in joules.', 'For an ideal gas PV=nRT.'
    retrieval.return_value.invoke.return_value = [SimpleNamespace(
        metadata=dict(source='physics.pdf', page=2), page_content=one + ' ' + two)]
    llm.return_value.invoke.side_effect = [SimpleNamespace(content=json.dumps([
        dict(QUESTIONS[0], quote=one), dict(QUESTIONS[1], quote=quote)])) for quote in ('A fabricated excerpt.', two)]
    session = start(evidence='notes')
    assert session['total'] == 2 and 'citation' not in session['question']
    assert llm.return_value.invoke.call_count == 2
    repair = llm.return_value.invoke.call_args
    assert 'must come from the supplied material' in repair.args[0][0].content
    assert repair.kwargs['format']['$defs']['Question']['properties']['quote']['enum'] == [one, two]
    assert submit(session).json()['answers'][0]['citation']['quote'] == one


def test_partial_topic_coverage_is_not_a_concept_failure():
    from app.coach import summary
    state = dict(topic='Physics', mode='exam', deadline=1,
                 questions=[dict(QUESTIONS[0], topic=name) for name in ['Energy', 'Motion', 'Energy', 'Motion', 'Power']],
                 answers=[dict(result=dict(score=100)), dict(result=dict(score=0, key_missed=['Velocity']))])
    result = summary(state)
    assert (result['score'], result['attempted'], result['missed'], result['timed_out']) == (20, 2, 1, 3)
    assert [(t['topic'], t['score'], t['attempts'], t['unanswered']) for t in result['topics']] == [
        ('Energy', 50, 1, 1), ('Motion', 0, 1, 1), ('Power', 0, 0, 1)]
    assert [t['topic'] for t in result['weak']] == ['Motion']
    assert 'higher difficulty' not in str(result['next_actions'])
