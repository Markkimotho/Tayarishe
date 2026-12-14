from unittest.mock import Mock, patch
from app.quiz import validate_answer, _extract_json


def test_rubric_drives_total_and_pass_threshold():
    model = Mock()
    model.invoke.return_value.content = '{"score":100,"feedback":"Check units", "rubric":{"reasoning":20,"accuracy":10,"clarity":10}}'
    with patch('app.quiz._get_llm', return_value=model):
        result = validate_answer('Calculate force', '6 N', '6 J')
    assert result['score'] == 40
    assert not result['is_correct']
    assert result['rubric']['accuracy'] == 10


def test_reasoning_text_is_not_json_evidence():
    assert _extract_json('<think>[invented]</think> {"score": 80}') == {'score': 80}


def test_ungradable_or_missing_decision_does_not_award_a_mark():
    import json
    model = Mock()
    for extra in ({}, {'gradable': False}, {'gradable': 'false'}):
        model.invoke.return_value.content = json.dumps(dict(score=95, feedback='Conflict',
            rubric=dict(reasoning=40, accuracy=35, clarity=20), **extra))
        with patch('app.quiz._get_llm', return_value=model):
            result = validate_answer('Force?', '6 N', '6 J', require_rubric=True)
        assert result['feedback'].startswith('Could not grade answer:')


def test_explicit_abstention_is_distinct_from_provider_failure():
    model = Mock()
    with patch('app.quiz._get_llm', return_value=model):
        model.invoke.return_value.content = '{"gradable":false,"score":0,"feedback":"Sources disagree"}'
        assert validate_answer('How many?', 'two', 'four', require_rubric=True)['abstained']
        model.invoke.return_value.content = 'Provider error'
        assert not validate_answer('How many?', 'two', 'four', require_rubric=True).get('abstained')


def test_rubric_rejects_boolean_or_invented_dimensions():
    import json
    for invalid in [dict(reasoning=True, accuracy=40, clarity=20),
                    dict(reasoning=40, accuracy=25, clarity=15, bonus=10)]:
        with patch('app.quiz._get_llm') as model:
            model.return_value.invoke.return_value.content = json.dumps(
                dict(gradable=True, score=90, feedback='Correct', rubric=invalid))
            result = validate_answer('Explain', 'Reference', 'My method', require_rubric=True)
        assert result['feedback'].startswith('Could not grade answer:')


def test_provider_cannot_turn_boolean_score_into_one_point():
    model = Mock()
    with patch('app.quiz._get_llm', return_value=model):
        model.invoke.return_value.content = '{"score":true,"feedback":"Unclear"}'
        result = validate_answer('Explain', 'Reference', 'My answer')
        assert result['feedback'].startswith('Could not grade answer:')
