"""Monotonic closure markers survive workspace purge and block stale sign-ins."""
from contextlib import closing, contextmanager
from enum import IntEnum
import hashlib
from pathlib import Path
import sqlite3

from fastapi import HTTPException

from app import db
from app.config import get_base_settings


class Stage(IntEnum):
    ACTIVE = 0
    BILLING = 1
    DATA = 2
    IDENTITY = 3
    CLOSED = 4


def _key(workspace):
    return hashlib.sha256(('closure:' + workspace).encode()).hexdigest()


def _check(stage):
    if stage == Stage.CLOSED:
        raise HTTPException(401, 'This account has been closed.')
    if stage != Stage.ACTIVE:
        raise HTTPException(409, 'Deletion is pending. Retry deletion from Account.')


@contextmanager
def writing(workspace: str):
    """Serialize short writes with the closure marker, including when no marker exists yet.

    A writer either commits before the marker (and will be purged) or observes it
    and stops. Never include model calls or external requests in this scope.
    """
    settings = get_base_settings()
    if db.enabled():
        with db.transaction() as conn:
            if settings.auth_mode == 'oidc':
                key = _key(workspace)
                conn.execute('SELECT pg_advisory_xact_lock_shared(hashtextextended(%s, 0))', (key,))
                row = conn.execute('SELECT stage FROM app.account_closures WHERE workspace=%s', (key,)).fetchone()
                _check(row['stage'] if row else Stage.ACTIVE)
            yield conn
    elif settings.auth_mode == 'oidc':
        # A read transaction on the marker file keeps closure from committing
        # until the nested file or SQLite write completes.
        with _markers() as conn:
            conn.execute('BEGIN')
            row = conn.execute('SELECT stage FROM closures WHERE account_key=?', (_key(workspace),)).fetchone()
            _check(row[0] if row else Stage.ACTIVE)
            yield None
    else:
        yield None


@contextmanager
def _markers():
    path = Path(get_base_settings().usage_db).with_name('closures.sqlite3')
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path, timeout=10)) as conn, conn:
        conn.execute('CREATE TABLE IF NOT EXISTS closures (account_key TEXT PRIMARY KEY, stage INTEGER NOT NULL)')
        yield conn


def status(workspace: str, advance: Stage | None = None) -> Stage:
    key = _key(workspace)
    if db.enabled():
        with db.transaction() as conn:
            if advance:
                conn.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))', (key,))
                conn.execute('INSERT INTO app.account_closures AS c (workspace, stage) VALUES (%s, %s) '
                             'ON CONFLICT (workspace) DO UPDATE SET stage=greatest(c.stage, excluded.stage)',
                             (key, int(advance)))
            row = conn.execute('SELECT stage FROM app.account_closures WHERE workspace=%s', (key,)).fetchone()
            return Stage(row['stage']) if row else Stage.ACTIVE
    path = Path(get_base_settings().usage_db).with_name('closures.sqlite3')
    if not advance and not path.exists():
        return Stage.ACTIVE
    with _markers() as conn:
        if advance:
            conn.execute('INSERT INTO closures VALUES (?, ?) ON CONFLICT(account_key) '
                         'DO UPDATE SET stage=max(closures.stage, excluded.stage)', (key, int(advance)))
        row = conn.execute('SELECT stage FROM closures WHERE account_key=?', (key,)).fetchone()
        return Stage(row[0]) if row else Stage.ACTIVE
