from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings

engine = create_engine(settings.database_url, pool_pre_ping=True)


@event.listens_for(engine, "connect")
def configure_mysql_connection(connection, record) -> None:
    cursor = connection.cursor()
    try:
        cursor.execute("SET SESSION default_storage_engine = InnoDB")
        cursor.execute("SET SESSION collation_connection = 'utf8mb4_unicode_ci'")
    finally:
        cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def get_db() -> Generator[Session, None, None]:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
