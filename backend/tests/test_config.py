from pathlib import Path

import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_env_example_configures_mysql_and_local_cors() -> None:
    env_file = Path(__file__).resolve().parents[2] / ".env.example"
    settings = Settings(_env_file=env_file)

    assert settings.database_url.startswith("mysql+pymysql://")
    assert "/simpul?" in settings.database_url
    assert "charset=utf8mb4" in settings.database_url
    assert settings.test_database_url is not None
    assert "/simpul_test?" in settings.test_database_url
    assert "charset=utf8mb4" in settings.test_database_url
    assert settings.cors_origins == [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    assert settings.auth_refresh_transport == "cookie"
    assert settings.auth_cookie_samesite == "lax"
    assert settings.auth_cookie_secure is False


def test_database_url_rejects_non_mysql_driver() -> None:
    with pytest.raises(ValidationError):
        Settings(database_url="sqlite:///simpul.db", _env_file=None)


def test_test_database_url_must_target_simpul_test() -> None:
    with pytest.raises(ValidationError):
        Settings(
            database_url="mysql+pymysql://user:pass@localhost/simpul?charset=utf8mb4",
            test_database_url="mysql+pymysql://user:pass@localhost/simpul?charset=utf8mb4",
            _env_file=None,
        )


def test_encryption_keyring_requires_a_valid_32_byte_key() -> None:
    with pytest.raises(ValidationError):
        Settings(
            database_url="mysql+pymysql://user:pass@localhost/simpul?charset=utf8mb4",
            encryption_keys={"dev-v1": "not-base64"},
            encryption_active_key_id="dev-v1",
            _env_file=None,
        )
