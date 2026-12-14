"""Requests authenticated before deletion must recheck ownership at the write boundary."""
import sqlite3

import pytest
from fastapi import HTTPException

from app import closures, coach, db, drawings, flashcards, jobs, limits, profile, purge
from app.config import get_base_settings
from app.workspace import workspace_id


@pytest.fixture(params=['files', 'postgres'])
def backend(request, tmp_path, monkeypatch):
    settings = get_base_settings()
    for key, value in dict(storage_backend=request.param, auth_mode='oidc', coach_db=str(tmp_path/'coach/sessions.sqlite3'),
                           flashcards_dir=str(tmp_path/'decks'), profiles_dir=str(tmp_path/'profiles')).items():
        monkeypatch.setattr(settings, key, value)
    if request.param == 'postgres':
        request.getfixturevalue('pg')
    token = workspace_id.set('u-retired')
    try:
        yield request.param
    finally:
        workspace_id.reset(token)


def start_session():
    with coach.connect() as store:
        store.put(dict(id='late', learner='me'))


def submit_drawing():
    with drawings.connect() as store:
        store.insert('late', 'me', {}, b'png')


@pytest.mark.parametrize('write', [
    limits.consume, start_session, submit_drawing,
    lambda: jobs.enqueue('scrape', {'topic': 'late'}),
    lambda: profile.save(profile.LearnerProfile(display_name='Late')),
    lambda: flashcards.create_deck('Late'),
], ids=['budget', 'coach', 'drawing', 'upload', 'profile', 'deck'])
def test_request_admitted_before_closure_cannot_repopulate_workspace(backend, write):
    workspace = workspace_id.get()
    limits.consume()
    closures.status(workspace, closures.Stage.BILLING)
    with pytest.raises(HTTPException) as pending:
        write()
    assert pending.value.status_code == 409
    purge.purge_workspace(workspace)
    closures.status(workspace, closures.Stage.CLOSED)
    with pytest.raises(HTTPException) as closed:
        write()
    assert closed.value.status_code == 401
    if backend == 'postgres':
        with db.transaction() as conn:
            assert conn.execute('SELECT count(*) AS n FROM app.usage_events WHERE workspace=%s', (workspace,)).fetchone()['n'] == 0
    else:
        with sqlite3.connect(get_base_settings().usage_db) as conn:
            assert conn.execute('SELECT count(*) FROM usage WHERE workspace=?', (workspace,)).fetchone()[0] == 0
    token = workspace_id.set('u-neighbour')
    try:
        write()
    finally:
        workspace_id.reset(token)
