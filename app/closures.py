"""Monotonic closure markers survive workspace purge and block stale sign-ins."""
from contextlib import closing
from enum import IntEnum
import hashlib
from pathlib import Path
import sqlite3

from app import db
from app.config import get_base_settings


class Stage(IntEnum):
    ACTIVE = 0
    BILLING = 1
    DATA = 2
    IDENTITY = 3
    CLOSED = 4


def status(workspace: str, advance: Stage | None = None) -> Stage:
    key = hashlib.sha256(('closure:' + workspace).encode()).hexdigest()
    if db.enabled():
        with db.transaction() as conn:
            if advance:
                conn.execute('INSERT INTO app.account_closures AS c (account_key, stage) VALUES (%s, %s) '
                             'ON CONFLICT (account_key) DO UPDATE SET stage=greatest(c.stage, excluded.stage)',
                             (key, int(advance)))
            row = conn.execute('SELECT stage FROM app.account_closures WHERE account_key=%s', (key,)).fetchone()
            return Stage(row['stage']) if row else Stage.ACTIVE
    path = Path(get_base_settings().usage_db).with_name('closures.sqlite3')
    if not advance and not path.exists():
        return Stage.ACTIVE
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path, timeout=10)) as conn, conn:
        conn.execute('CREATE TABLE IF NOT EXISTS closures (account_key TEXT PRIMARY KEY, stage INTEGER NOT NULL)')
        if advance:
            conn.execute('INSERT INTO closures VALUES (?, ?) ON CONFLICT(account_key) '
                         'DO UPDATE SET stage=max(closures.stage, excluded.stage)', (key, int(advance)))
        row = conn.execute('SELECT stage FROM closures WHERE account_key=?', (key,)).fetchone()
        return Stage(row[0]) if row else Stage.ACTIVE
