from datetime import UTC, datetime, timedelta, timezone
from uuid import uuid4

import pytest
from sqlalchemy.dialects import mysql

from app.db.base import UTCDateTime, UUIDChar36
from app.modules.auth.models import Role, StudyProgram, User, UserRole


def test_uuid_columns_use_char_36() -> None:
    for model in (Role, StudyProgram, User, UserRole):
        assert model.__table__.c.id.type.load_dialect_impl(mysql.dialect()).length == 36


def test_models_declare_mysql_engine_charset_and_collation() -> None:
    for model in (Role, StudyProgram, User, UserRole):
        table_options = model.__table__.dialect_options["mysql"]
        assert table_options["engine"] == "InnoDB"
        assert table_options["charset"] == "utf8mb4"
        assert table_options["collate"] == "utf8mb4_unicode_ci"


def test_uuid_type_round_trips_uuid_values() -> None:
    value = uuid4()
    uuid_type = UUIDChar36()

    assert uuid_type.process_bind_param(value, mysql.dialect()) == str(value)
    assert uuid_type.process_result_value(str(value), mysql.dialect()) == value


def test_utc_datetime_normalizes_to_utc_and_restores_timezone() -> None:
    value = datetime(2026, 12, 23, 4, tzinfo=timezone(timedelta(hours=8)))
    timestamp_type = UTCDateTime()

    stored = timestamp_type.process_bind_param(value, mysql.dialect())
    restored = timestamp_type.process_result_value(stored, mysql.dialect())

    assert stored == datetime(2026, 12, 22, 20)
    assert restored == value.astimezone(UTC)


def test_utc_datetime_rejects_naive_values() -> None:
    with pytest.raises(ValueError, match="zona waktu"):
        UTCDateTime().process_bind_param(datetime(2026, 12, 22), mysql.dialect())
