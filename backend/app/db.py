import datetime as dt
from contextlib import contextmanager
from decimal import Decimal
from typing import Any, Iterator, Optional

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from . import config


def connect() -> psycopg.Connection:
    return psycopg.connect(
        host=config.DB_HOST,
        port=config.DB_PORT,
        user=config.DB_USER,
        password=config.DB_PASSWORD,
        dbname=config.DB_NAME,
        row_factory=dict_row,
    )


@contextmanager
def transaction() -> Iterator[psycopg.Connection]:
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _plain(value: Any) -> Any:
    if isinstance(value, dt.datetime):
        return value.isoformat()
    if isinstance(value, dt.time):
        return value.strftime("%H:%M")
    if isinstance(value, dt.date):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    return value


def plain(row: Optional[dict]) -> Optional[dict]:
    if row is None:
        return None
    return {key: _plain(value) for key, value in row.items()}


def fetch_all(sql: str, params: tuple = (), conn: Optional[psycopg.Connection] = None) -> list:
    if conn is not None:
        return [plain(r) for r in conn.execute(sql, params).fetchall()]
    with transaction() as c:
        return [plain(r) for r in c.execute(sql, params).fetchall()]


def fetch_one(sql: str, params: tuple = (), conn: Optional[psycopg.Connection] = None) -> Optional[dict]:
    if conn is not None:
        return plain(conn.execute(sql, params).fetchone())
    with transaction() as c:
        return plain(c.execute(sql, params).fetchone())


def execute(sql: str, params: tuple = (), conn: Optional[psycopg.Connection] = None) -> int:
    if conn is not None:
        return conn.execute(sql, params).rowcount
    with transaction() as c:
        return c.execute(sql, params).rowcount


def json_param(value: Any) -> Jsonb:
    return Jsonb(value)
