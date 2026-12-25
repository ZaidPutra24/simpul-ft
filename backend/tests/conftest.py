from pathlib import Path

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from alembic import command


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture(scope="session")
def test_engine():
    from app.core.config import settings

    if not settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL wajib diatur untuk tes integrasi.", pytrace=False)

    url = make_url(settings.test_database_url)
    if url.get_backend_name() != "mysql" or url.get_driver_name() != "pymysql":
        pytest.fail("TEST_DATABASE_URL harus memakai mysql+pymysql.", pytrace=False)
    if url.database != "simpul_test":
        pytest.fail("Tes hanya boleh memakai database MySQL simpul_test.", pytrace=False)

    engine = create_engine(settings.test_database_url, pool_pre_ping=True)
    connection_failed = False
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
            alembic_config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
            alembic_config.attributes["connection"] = connection
            command.upgrade(alembic_config, "head")
    except SQLAlchemyError:
        engine.dispose()
        connection_failed = True
    if connection_failed:
        pytest.fail(
            "Tidak dapat menghubungkan atau menjalankan migrasi pada MySQL simpul_test.",
            pytrace=False,
        )

    yield engine
    engine.dispose()


@pytest.fixture
def db_session(test_engine):
    connection = test_engine.connect()
    transaction = connection.begin()
    session_factory = sessionmaker(bind=connection, autoflush=False, autocommit=False)
    session = session_factory()
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture
def application():
    from app.main import app

    return app


@pytest.fixture
def client(application):
    with TestClient(application) as test_client:
        yield test_client


@pytest.fixture
def database_client(application, db_session):
    from app.db.session import get_db

    def override_get_db():
        with Session(db_session.connection()) as session:
            yield session

    application.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(application) as test_client:
            yield test_client
    finally:
        application.dependency_overrides.clear()
