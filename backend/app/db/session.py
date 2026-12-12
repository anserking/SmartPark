import os
from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import settings


def _engine_options() -> dict[str, object]:
    """Connection settings. On Vercel each invocation is short-lived and many may run at once,
    so no pool is kept and statements are not prepared (hosted poolers such as Neon's reject
    server-side prepared statements)."""
    if os.getenv("VERCEL"):
        return {"poolclass": NullPool, "connect_args": {"prepare_threshold": None}}
    return {"pool_pre_ping": True}


engine = create_engine(settings.database_url, **_engine_options())
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    with SessionLocal() as session:
        yield session
