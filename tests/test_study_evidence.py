import json
from unittest.mock import patch

from langchain_core.documents import Document
import pytest

from app import evidence, flashcards, quiz
from app.generation import GenerationFailed
from app.retriever import relevant_documents


@pytest.mark.parametrize('term', ['AI', 'ML', 'Go', 'C#', 'C++', 'O(n)', 'SQL'])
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


@pytest.mark.parametrize('query,expected,unrelated', [
    ('AI', 'Artificial intelligence systems', 'Maintain a healthy diet'),
    ('ML', 'Machine learning models', 'Pour 50 ml of water'),
    ('Go', 'Golang channels', 'We go outside after class'),
    ('C++ programming', 'C++17 standard library', 'C# programming'),
    ('C# programming', 'C Sharp compiler', 'C++ programming'),
    ('O(n)', 'O ( n ) linear complexity', 'O(n log n) comparisons'),
    ('SQL', 'Structured Query Language', 'NoSQL database'),
])
def test_short_topic_aliases_and_distractors(query, expected, unrelated):
    doc = Document(page_content=expected)
    assert relevant_documents(query, [Document(page_content=unrelated), doc]) == [doc]


@pytest.mark.parametrize('query,text', [
    ('Go', 'Go to the library.'), ('C#', 'Play the C sharp minor scale on piano.'),
    ('ML', 'Add 100 ML milk.'), ('AI', 'Rain and fair weather.'),
    ('SQL', 'NoSQL storage.'), ('C++', 'C and C# syntax.'), ('O(n)', 'O(1) versus O(n²).'),
])
def test_technical_distractors_abstain(query, text):
    assert not relevant_documents(query, [Document(page_content=text)])


@pytest.mark.parametrize('query,roster,course', [
    ('AI', 'The AI initials mark a learner on the class list.', 'Artificial intelligence uses search.'),
    ('AI', 'Student initials: AI. Group B.', 'AI uses heuristics for planning.'),
    ('ML', 'Her initials are ML.', 'Machine learning requires testing.'),
    ('ML', 'Initials ML. Add 100 ml of water.', 'ML generalisation errors.'),
])
def test_initials_do_not_displace_coursework_or_exclude_a_later_real_mention(query, roster, course):
    unrelated = Document(page_content=roster)
    combined = Document(page_content=f'{roster} {course}')
    assert relevant_documents(query, [unrelated, combined]) == [combined]
    assert relevant_documents(query, [unrelated]) == []
