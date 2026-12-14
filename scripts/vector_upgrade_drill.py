"""Rehearse pgvector upgrades using synthetic data and two local PostgreSQL distributions."""
import argparse
from contextlib import contextmanager
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from psycopg.conninfo import make_conninfo

from app import db, migrate_db


@contextmanager
def server(binaries: Path, data: Path):
    # Only a fresh private Unix socket. Never connect to a configured application database.
    command = [binaries / 'pg_ctl', '-D', data, '-w']
    subprocess.run([*command, '-l', data.parent / 'postgres.log', '-o', "-h '' -p 5432 -k " + str(data.parent), 'start'], check=True)
    try:
        db.configure(make_conninfo(host=str(data.parent), dbname='postgres', user='drill', port=5432))
        yield
    finally:
        db.close()
        subprocess.run([*command, 'stop'], check=True)


def verify_sample(expected: str):
    with db.transaction() as conn:
        version = conn.execute("SELECT extversion FROM pg_extension WHERE extname='vector'").fetchone()
        if not version or version['extversion'] != expected:
            raise RuntimeError(f'Expected pgvector {expected}, found {version}')
        nearest = conn.execute("SELECT label FROM sample ORDER BY embedding <=> '[1,0,0]' LIMIT 1").fetchone()
        if nearest != {'label': 'SQL'}:
            raise RuntimeError('Vector lookup did not survive the rehearsal')


def expect_rejection(check):
    try:
        check()
    except RuntimeError as exc:
        if 'pgvector 0.8' in str(exc):
            return
        raise
    raise RuntimeError('An old extension passed the compatibility check')


def probe():
    with db.transaction() as conn:
        conn.execute('SET TRANSACTION READ ONLY')
        migrate_db.check_vector(conn)


def rehearse(old: Path, new: Path):
    with TemporaryDirectory(prefix='tayarishe-vector-', dir='/tmp') as folder:
        root = Path(folder)
        original, candidate = root / 'original', root / 'candidate'
        subprocess.run([old / 'initdb', '-D', original, '-U', 'drill', '--locale=C', '-E', 'UTF8',
                        '--auth-local=trust', '--auth-host=reject'], check=True, stdout=subprocess.DEVNULL)
        with server(old, original):
            with db.transaction() as conn:
                conn.execute('CREATE EXTENSION vector')
                conn.execute('CREATE TABLE sample (label text, embedding vector(3))')
                conn.execute("INSERT INTO sample VALUES ('SQL','[1,0,0]'), ('Go','[0,1,0]')")
                conn.execute('CREATE INDEX ON sample USING hnsw (embedding vector_cosine_ops)')
            verify_sample('0.6.2')
            expect_rejection(probe)
        shutil.copytree(original, candidate)
        with server(new, candidate):
            # Replacing the binary leaves the extension metadata on the old version.
            expect_rejection(migrate_db.apply)
            expect_rejection(probe)
            verify_sample('0.6.2')
            with db.transaction() as conn:
                if conn.execute("SELECT to_regnamespace('app') AS schema").fetchone()['schema']:
                    raise RuntimeError('A rejected migration left a partial schema')
                conn.execute("ALTER EXTENSION vector UPDATE TO '0.8.7'")
            migrate_db.apply()
            probe()
            verify_sample('0.8.7')
        # A mismatched library after a binary rollback must also fail readiness.
        with server(old, candidate):
            expect_rejection(probe)
        with server(old, original):
            verify_sample('0.6.2')
            expect_rejection(probe)
    print('Verified rejection, upgrade, read-only capability check, vector search and rollback copy.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--old-bin', type=Path, required=True)
    parser.add_argument('--new-bin', type=Path, required=True)
    args = parser.parse_args()
    rehearse(args.old_bin.resolve(), args.new_bin.resolve())
