"""Release mode requires every journey on every explicitly requested chat model."""
import os

REQUIRED = {
    'test_mcq_generation_quality': 1,
    'test_validation_grades_correct_answer': 1,
    'test_code_assistant_returns_code_block': 1,
    'test_code_assistant_remembers_context': 1,
    'test_rubric_discriminates_answers': 12,
    'test_conflicting_evidence_requires_explicit_abstention': 1,
    'test_notes_exam': 1,
    'test_technical_interview': 1,
    'test_unsupported_notes': 1,
}


def release_models():
    if os.getenv('RELEASE_EVAL') != '1':
        return ()
    choices = {tuple(value.strip() for value in os.environ[key].split(','))
               for key in ('EVAL_MODELS', 'COACH_EVAL_MODELS') if os.getenv(key)}
    if len(choices) != 1:
        raise ValueError('Set EVAL_MODELS explicitly and remove conflicting COACH_EVAL_MODELS')
    models, = choices
    if not all(models) or len(set(models)) != len(models):
        raise ValueError('Expected unique, non-empty model aliases')
    return models


def missing_cases(models, counts):
    return [(model, test) for model in models for test, minimum in REQUIRED.items()
            if counts[model, test] < minimum]
