from collections import Counter

import pytest

from evals.release import REQUIRED, missing_cases, release_models


@pytest.mark.parametrize('modern,legacy', [('', ''), ('a', 'b'), ('a,a', ''), ('a,', ''), (' ', '')])
def test_release_requires_explicit_unambiguous_models(monkeypatch, modern, legacy):
    monkeypatch.setenv('RELEASE_EVAL', '1')
    monkeypatch.setenv('EVAL_MODELS', modern)
    monkeypatch.setenv('COACH_EVAL_MODELS', legacy)
    with pytest.raises(ValueError):
        release_models()


def test_require_every_mode_for_every_model(monkeypatch):
    monkeypatch.setenv('RELEASE_EVAL', '1')
    monkeypatch.setenv('EVAL_MODELS', 'first, second')
    monkeypatch.delenv('COACH_EVAL_MODELS', raising=False)
    models = release_models()
    assert models == ('first', 'second')
    assert missing_cases(models, Counter())
    counts = Counter({(model, name): count for model in models for name, count in REQUIRED.items()})
    assert not missing_cases(models, counts)
    counts['second', 'test_notes_exam'] = 0
    counts['first', 'test_rubric_discriminates_answers'] = 11
    assert set(missing_cases(models, counts)) == {
        ('first', 'test_rubric_discriminates_answers'), ('second', 'test_notes_exam')}
