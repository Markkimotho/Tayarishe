"""Bind generated items to a passage that was actually provided to the model."""
from pydantic import Field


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
                 text=d.page_content) for d in docs]


def locate(quote, material, source=None):
    """Match exact text modulo whitespace. This checks provenance, not logical entailment."""
    snippet = ' '.join((quote or '').split())
    if len(snippet) < 12:
        raise ValueError('Include a supporting passage of at least 12 characters')
    for doc in material:
        if source is not None and source != doc['source']:
            continue
        if snippet in ' '.join(doc['text'].split()):
            return dict(source=doc['source'], page=doc['page'], quote=snippet)
    raise ValueError('The excerpt must come from the supplied material')
