"""The live quiz gate must fail for missing results and HTTP errors."""
from unittest.mock import Mock

import pytest

from evals import test_quiz_eval as gate


def item(question):
    return dict(type='mcq', source='notes.pdf', question=question, options=dict(A='FIFO', B='LIFO', C='heap', D='set'), correct='A',
                explanation='The first arrival leaves first.')


def run(monkeypatch, rows):
    post = Mock(return_value=Mock(status_code=200, json=lambda: rows))
    monkeypatch.setattr(gate.client, 'post', post)
    gate.test_mcq_generation_quality('synthetic')


@pytest.mark.parametrize('rows', [
    [item('Q1')],
    [item('Q1'), item('Q2'), item(' q1 ')],
    [item('Q1'), item('Q2'), dict(item('Q3'), correct='F')],
    [item('Q1'), item('Q2'), dict(item('Q3'), options={'A': 'x', 'B': 'x'})],
    [item('Q1'), item('Q2'), None],
])
def test_quiz_gate_rejects_insufficient_distinct_valid_questions(monkeypatch, rows):
    with pytest.raises(AssertionError, match='requested'):
        run(monkeypatch, rows)


def test_quiz_gate_uses_documented_fraction_of_five(monkeypatch):
    run(monkeypatch, [item('Q1'), item('Q2'), item('Q3')])


def test_failed_generation_is_not_a_grade(monkeypatch):
    post = Mock(return_value=Mock(status_code=502, json=lambda: {'detail': 'error'}))
    monkeypatch.setattr(gate.client, 'post', post)
    with pytest.raises(AssertionError, match='before grading.*502'):
        gate.test_validation_grades_correct_answer('synthetic')
    post.assert_called_once()
