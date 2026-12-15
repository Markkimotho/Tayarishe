import pytest
from pydantic import ValidationError

from app.flashcards import RecallCard
from app.quiz import QuizItem


@pytest.mark.parametrize('field,echo', [
    ('question', 'Write distinct, source-grounded quiz questions for the requested objectives and exam context.'),
    ('sample_answer', 'If repair is true, use validation_feedback to correct the invalid batch and follow the schema and count.'),
])
def test_quiz_rejects_echoes_in_task_or_reference(field, echo):
    item = dict(type='short_answer', source='course.pdf', question='How is recall measured?', sample_answer='With a test.')
    with pytest.raises(ValidationError, match='instruction'):
        QuizItem.model_validate({**item, field: echo})


@pytest.mark.parametrize('field', ['front', 'back'])
def test_cards_reject_copied_instructions_but_allow_study_of_recall(field):
    card = dict(front='What is active recall?', back='Reconstruct an answer without notes.')
    assert RecallCard(**card).front == card['front']
    with pytest.raises(ValidationError, match='instruction'):
        RecallCard.model_validate({**card, field: 'Create atomic active-recall cards from the supplied evidence.'})
