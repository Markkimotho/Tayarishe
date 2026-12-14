"""Postgres connection pool for hosted storage (STORAGE_BACKEND=postgres)."""
from contextlib import contextmanager
from threading import RLock

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app.config import get_base_settings

_pool: ConnectionPool | None = None
_pool_lock = RLock()


def enabled() -> bool:
    return get_base_settings().storage_backend == 'postgres'


def configure(url: str, max_size: int = 20) -> None:
    global _pool
    with _pool_lock:
        candidate = ConnectionPool(url, min_size=1, max_size=max_size, open=True, check=ConnectionPool.check_connection,
                                   kwargs={'row_factory': dict_row, 'autocommit': False, 'application_name': 'tayarishe-app'})
        try:
            candidate.wait(timeout=15)
        except Exception:
            candidate.close()
            raise
        close()
        _pool = candidate


def close() -> None:
    global _pool
    with _pool_lock:
        if _pool is not None:
            _pool.close()
            _pool = None


def _ensure() -> ConnectionPool:
    # A burst of first requests must share one ready pool.
    with _pool_lock:
        if _pool is None:
            configure(get_base_settings().database_url.get_secret_value())
        return _pool


@contextmanager
def transaction():
    """One connection inside one transaction: commits on success, rolls back on any exception."""
    with _ensure().connection() as conn:
        yield conn


def raw_connect(url: str) -> psycopg.Connection:
    return psycopg.connect(url, row_factory=dict_row)
