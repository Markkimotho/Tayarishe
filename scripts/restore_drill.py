"""Exercise real PostgreSQL archives in disposable loopback databases only."""
from contextlib import contextmanager
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from time import monotonic
from uuid import uuid4

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict

ROOT = Path(__file__).resolve().parents[1]
SEED = {
    'app': """
        INSERT INTO app.learner_profiles(workspace,body) VALUES ('one','{"display_name":"A"}'),('two','{}');
        INSERT INTO app.flashcard_decks(workspace,id,body) VALUES ('one','deck','{"cards":[]}');
        INSERT INTO app.account_closures VALUES ('synthetic-closed',4);
        INSERT INTO app.ingestion_jobs(workspace,id,owner,kind,payload,state,updated)
          VALUES ('one','job','one','upload','{}','pending',0);
        INSERT INTO app.chunks(workspace,collection,id,content,embedding)
          VALUES ('one','docs','chunk','C++',array_fill(1::real,ARRAY[1024])::vector);
    """,
    'billing': """
        INSERT INTO billing.accounts(id) VALUES ('one');
        INSERT INTO billing.payments(provider,provider_ref,account_id,gross_minor,currency,credits_micros,status)
          VALUES ('test','receipt','one',100,'USD',1000000,'completed');
        INSERT INTO billing.ledger(account_id,amount_micros,hold_micros,kind,ref)
          VALUES ('one',1000000,0,'topup','receipt'),('one',0,200000,'reserve','request');
        INSERT INTO billing.reservations(request_id,account_id,amount_micros,action,alias)
          VALUES ('request','one',200000,'coach','fixture');
        INSERT INTO billing.balances VALUES ('one',800000,200000,0);
    """,
}
CHECKS = {
    'app': [
        ("SELECT workspace,body->>'display_name' FROM app.learner_profiles ORDER BY workspace", [('one','A'),('two',None)]),
        ("SELECT workspace,id FROM app.flashcard_decks", [('one','deck')]),
        ("SELECT account_key,stage FROM app.account_closures", [('synthetic-closed',4)]),
        ("SELECT workspace,id,state FROM app.ingestion_jobs", [('one','job','pending')]),
        ("SELECT workspace,content FROM app.chunks ORDER BY embedding <=> array_fill(1::real,ARRAY[1024])::vector LIMIT 1",
         [('one','C++')]),
    ],
    'billing': [
        ("SELECT provider_ref,status FROM billing.payments", [('receipt','completed')]),
        ("SELECT account_id,sum(amount_micros),sum(hold_micros) FROM billing.ledger GROUP BY account_id",
         [('one',1000000,200000)]),
        ("SELECT account_id,available_micros,reserved_micros FROM billing.balances", [('one',800000,200000)]),
        ("SELECT account_id,amount_micros,status FROM billing.reservations", [('one',200000,'open')]),
    ],
}


@contextmanager
def disposable(admin):
    name = 'drill_' + uuid4().hex
    admin.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(name)))
    try:
        yield name
    finally:
        admin.execute(sql.SQL('DROP DATABASE {}').format(sql.Identifier(name)))


def verify(conn, schema, versions):
    for query, expected in CHECKS[schema] + [(f'SELECT version FROM {schema}.schema_migrations ORDER BY version', versions)]:
        if conn.execute(query).fetchall() != expected:
            raise RuntimeError(f'{schema} recovery check failed for {query}')
    if schema == 'billing':
        # A replay must leave one credit. Roll back this check after it completes.
        row = conn.execute("""INSERT INTO billing.ledger(account_id,amount_micros,kind,ref)
                              VALUES ('one',1000000,'topup','receipt')
                              ON CONFLICT(kind,ref) DO NOTHING RETURNING id""").fetchone()
        if row is not None:
            raise RuntimeError('Replay credited the receipt twice')
        conn.rollback()


def run():
    info = conninfo_to_dict(os.environ['APP_TEST_DATABASE_URL'])
    if info.get('host') not in ('127.0.0.1', '::1') or set(info) - {'host','port','user','password','dbname'}:
        raise ValueError('Use a disposable loopback PostgreSQL instance with a numeric host')
    env = dict(PATH=os.environ['PATH'], PGHOST=info['host'], PGPORT=info.get('port','5432'),
               PGUSER=info['user'], PGPASSWORD=info.get('password',''))
    reports = {}
    with psycopg.connect(**info, autocommit=True) as admin, TemporaryDirectory() as folder:
        for schema, base in [('app','app'), ('billing','services/billing/billing')]:
            migrations = sorted((ROOT / base / 'migrations').glob('*.sql'))
            versions = [(m.stem,) for m in migrations]
            with disposable(admin) as source, disposable(admin) as target:
                with psycopg.connect(**dict(info, dbname=source)) as conn:
                    conn.execute(f'CREATE SCHEMA {schema}')
                    conn.execute(f'CREATE TABLE {schema}.schema_migrations(version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT now())')
                    for migration in migrations:
                        conn.execute(migration.read_text())
                        conn.execute(f'INSERT INTO {schema}.schema_migrations(version) VALUES (%s)', (migration.stem,))
                    conn.execute(SEED[schema])
                    conn.commit()
                    verify(conn, schema, versions)
                archive = Path(folder) / schema
                subprocess.run(['pg_dump','-Fc','-f',archive,source], env=env, check=True)
                digest = sha256(archive.read_bytes()).hexdigest()
                start = monotonic()
                subprocess.run(['pg_restore','--exit-on-error','--single-transaction','-d',target,archive], env=env, check=True)
                with psycopg.connect(**dict(info, dbname=target)) as conn:
                    verify(conn, schema, versions)
                reports[schema] = dict(archive_sha256=digest, migrations=len(versions),
                                       restore_and_verify_ms=round(1000*(monotonic()-start)))
    print(json.dumps(reports, indent=2))


if __name__ == '__main__':
    run()
