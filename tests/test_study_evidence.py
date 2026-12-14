import json
from unittest.mock import patch

from langchain_core.documents import Document
import pytest

from app import evidence, flashcards, quiz
from app.generation import GenerationFailed
from app.retriever import relevant_documents


@pytest.mark.parametrize('term', ['AI', 'ML', 'Go', 'C#', 'C++', 'O(n)'])
def test_short_topics(term):
    doc = Document(page_content=f'The course includes {term} today')
    assert relevant_documents(term, [doc, Document(page_content='Unrelated')]) == [doc]


def test_excerpt_must_come_from_the_named_source():
    with pytest.raises(ValueError):
        evidence.locate('This is a sentence.', [dict(text='This is a sentence.', source='a', page=1)], 'b')


@pytest.mark.parametrize('valid', [True, False])
def test_deck_and_quiz_verify_passages(valid):
    text = 'A newton measures force.'
    quote = text if valid else 'Nothing in the text.'
    doc = Document(page_content=text, metadata=dict(source='notes.pdf', page=3))
    for module, target, item, call in [
        (flashcards, 'chat_model', dict(front='Which unit?', back='Newton'), flashcards.generate_cards),
        (quiz, '_get_llm', dict(type='mcq', question='Which unit?', source='notes.pdf', options=dict(
            A='Newton', B='Joule', C='Watt', D='Pa'), correct='A', explanation=text), quiz.generate_questions),
    ]:
        with patch.object(module, 'get_retriever') as retrieve, patch.object(module, target) as model:
            retrieve.return_value.invoke.return_value = [doc]
            model.return_value.invoke.return_value.content = json.dumps([dict(item, quote=quote)])
            if valid:
                result = call('force', n=1, strict=True)
                assert result[0]['citation'] == dict(quote=text, source='notes.pdf', page=3)
            else:
                with pytest.raises(GenerationFailed):
                    call('force', n=1, strict=True)
