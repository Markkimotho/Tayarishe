"""Bind generated items to a passage that was actually provided to the model."""
import hashlib
import re

from pydantic import Field

from app.safety import SafetyError


class NotesUnavailable(Exception):
    """The search failed. It did not establish that the notes were empty."""


def retrieve(factory, topic, top_k, source):
    try:
        return factory(top_k=top_k, source=source).invoke(topic)
    except SafetyError:
        raise
    except Exception as exc:
        raise NotesUnavailable() from exc


def fitting(docs, render, limit=12000):
    """Keep whole passages, counting the labels and separators in the actual prompt."""
    selected = []
    for doc in docs:
        if doc.page_content.strip() and len(render([*selected, doc])) <= limit:
            selected.append(doc)
    return selected


def quote_field():
    return Field(default=None, max_length=400, description=(
        'A verbatim supporting excerpt of 12 to 400 characters from one supplied passage. '
        'Use null for general knowledge. Never include the source label in the excerpt.'))


def require_quote(schema: dict):
    schema['required'].append('quote')
    field = schema['properties']['quote']
    schema['properties']['quote'] = dict(type='string', minLength=12, maxLength=400, description=field['description'])


def passages(docs):
    return [dict(source=str(d.metadata.get('source', 'unknown')), page=d.metadata.get('page', '?'),
                 text=d.page_content, chunk_id=d.metadata.get('id')) for d in docs]


def locate(quote, material, source=None):
    """Match exact text modulo whitespace. This checks provenance, not logical entailment."""
    snippet = ' '.join((quote or '').split())
    if len(snippet) < 12:
        raise ValueError('Include a supporting passage of at least 12 characters')
    pattern = re.compile(r'\s+'.join(map(re.escape, snippet.split())))
    matches = []
    for doc in material:
        if source is not None and source != doc['source']:
            continue
        text = doc['text']
        match = pattern.search(text)
        if not match:
            continue
        citation = dict(source=doc['source'], page=doc['page'], quote=snippet)
        # Older stored sessions lack stable chunk identifiers. Retain their
        # citation shape without inventing an ID that cannot be looked up.
        if doc.get('chunk_id'):
            citation.update(chunk_id=doc['chunk_id'], start=match.start(), end=match.end(),
                            content_sha256=hashlib.sha256(text.encode()).hexdigest())
        matches.append(citation)
    if not matches:
        raise ValueError('The excerpt must come from the supplied material')
    if len({(m['source'], m['page'], m.get('chunk_id')) for m in matches}) > 1:
        raise ValueError('The excerpt occurs in multiple passages. Include more distinguishing text.')
    return matches[0]


def constrain_repair(schema, material):
    """Guide a failed batch with exact excerpts when the entire selection is short."""
    choices = {}
    for doc in material:
        for text in re.split(r'(?<=[.!?])\s+', ' '.join(doc['text'].split())):
            if not 12 <= len(text) <= 400:
                continue
            choices[text] = None
            if len(choices) > 16 or sum(map(len, choices)) > 1600:
                return
    unambiguous = []
    for text in choices:
        try:
            locate(text, material)
        except ValueError:
            continue
        unambiguous.append(text)
    if len(unambiguous) >= 2:
        schema['properties']['quote']['enum'] = unambiguous
