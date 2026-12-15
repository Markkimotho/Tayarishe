"""Run the fixed upload benchmark with configured embeddings in a fresh loopback database."""
import json
import os
from tempfile import TemporaryDirectory
from time import monotonic

import psycopg
from psycopg.conninfo import conninfo_to_dict, make_conninfo
import pymupdf
from fastapi.testclient import TestClient

from app import db, jobs, migrate_db
from app.api import app
from app.config import get_base_settings
from app.retriever import get_retriever
from app.workspace import workspace_id
from scripts.restore_drill import disposable

PAGES = {
    'AI': 'AI uses heuristics for search and planning under uncertainty.',
    'ML': 'ML trains predictive models on labelled examples and tests on held-out data.',
    'C++': 'C++ manages resources using constructors, destructors and RAII.',
    'C#': 'C# uses the .NET runtime and supports asynchronous tasks.',
    'Go': 'Go uses channels to communicate between concurrent goroutines.',
    'O(n)': 'O(n) describes an algorithm which visits every input element exactly once.',
    'SQL': 'SQL joins two relational tables on matching column values.',
}


ALIASES = ('artificial intelligence', 'machine learning', 'C plus plus', 'C sharp',
           'Golang', 'linear time', 'Structured Query Language')
DISTRACTORS = (
    'The AI initials here are a student name, not the field of study.',
    'The recipe uses 100 ml of milk.', 'C is a procedural programming language.',
    'Play the C sharp chord on a keyboard.', 'We go to school by bus.',
    'O(1) means constant time.', 'NoSQL stores can use key and value pairs.',
)


def _upload(name, sentences):
    with pymupdf.open() as pdf:
        for sentence in sentences:
            pdf.new_page().insert_textbox((48, 48, 520, 720), (sentence + ' ') * 5)
        raw = pdf.tobytes()
    response = TestClient(app).post('/api/kb/jobs/upload', files={'files': (name, raw, 'application/pdf')})
    if response.status_code != 202 or not jobs.run_once():
        raise RuntimeError('Synthetic PDF admission or worker failed')
    if jobs.get_job(response.json()['jobs'][0]['id'])['state'] != 'completed':
        raise RuntimeError('Indexing failed. Check parser, embedding availability and dimension.')


def _ranks(queries):
    search = get_retriever(top_k=3)
    ranks = {}
    for page, (query, sentence) in enumerate(zip(queries, PAGES.values(), strict=True)):
        hits = search.invoke(query)
        ranks[query] = next((i for i, hit in enumerate(hits, 1)
                             if hit.metadata.get('page') == page and hit.metadata.get('source') == 'tech.pdf'
                             and sentence in hit.page_content), None)
    return ranks


def benchmark():
    start = monotonic()
    _upload('tech.pdf', [*PAGES.values(), 'We go to the store and buy 100 ml of milk.'])
    ranks = _ranks(PAGES)
    search = get_retriever(top_k=3)
    absent = ['thermodynamics', 'photosynthesis', 'astronomy']
    false_matches = sum(bool(search.invoke(query)) for query in absent)
    return dict(rank=ranks, positives=len(PAGES), first=sum(r == 1 for r in ranks.values()),
                recalled_at_3=sum(bool(r) for r in ranks.values()), negatives=len(absent),
                false_matches=false_matches, abstentions=len(absent) - false_matches,
                elapsed_ms=round((monotonic() - start) * 1000))


def competing_sources():
    # Run after benchmark() so its original measurements remain comparable.
    _upload('distractors.pdf', DISTRACTORS)
    literal, variants = _ranks(PAGES), _ranks(ALIASES)
    token = workspace_id.set('unrelated-benchmark-owner')
    try:
        other = get_retriever(top_k=3)
        leaks = sum(bool(other.invoke(query)) for query in PAGES)
    finally:
        workspace_id.reset(token)
    return dict(literal=literal, variants=variants, unrelated_hits=leaks,
                passed=not leaks and all(rank == 1 for rank in (*literal.values(), *variants.values())))


def main():
    settings = get_base_settings()
    info = conninfo_to_dict(os.environ['APP_TEST_DATABASE_URL'])
    if info.get('host') not in ('127.0.0.1', '::1') or set(info) - {'host', 'port', 'user', 'password', 'dbname'}:
        raise ValueError('Use disposable loopback PostgreSQL only')
    if settings.production or settings.auth_enabled or settings.billing_enabled:
        raise ValueError('Run in a dedicated evaluation environment without learner accounts or billing')
    alias = settings.embedding_alias if settings.inference_backend == 'gateway' else settings.ollama_embedding_model
    with psycopg.connect(**info, autocommit=True) as admin, disposable(admin) as name, TemporaryDirectory() as temp:
        settings.storage_backend = 'postgres'
        settings.jobs_dir = temp
        settings.embedded_worker = False
        db.configure(make_conninfo(**dict(info, dbname=name)))
        try:
            migrate_db.apply()
            report = benchmark()
            report['competing'] = competing_sources()
        finally:
            db.close()
    print(json.dumps(dict(backend=settings.inference_backend, embedding=alias, **report)))
    if report['first'] != 7 or report['false_matches'] or not report['competing']['passed']:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
