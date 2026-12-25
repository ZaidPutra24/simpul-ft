import pytest
from sqlalchemy import CheckConstraint
from sqlalchemy.dialects import mysql
from sqlalchemy.orm import configure_mappers
from sqlalchemy.schema import CreateTable

from app.db.base import Base, UTCDateTime, UUIDChar36
from app.db.types import EnumString
from app.modules.audit.models import AuditLog
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role
from app.modules.files.models import StoredFile
from app.modules.simpul.models import (
    Aspiration,
    Feedback,
    Mediation,
    MediationAgreement,
    Report,
    ReportAssignment,
    ReportAttachment,
    ReportCategory,
    ReportMessage,
    ReportStatusHistory,
)


def test_all_erd_tables_are_mapped() -> None:
    configure_mappers()

    expected_tables = {
        "study_programs",
        "roles",
        "users",
        "user_roles",
        "files",
        "feedbacks",
        "audit_logs",
        "report_categories",
        "reports",
        "report_attachments",
        "report_assignments",
        "report_status_history",
        "report_messages",
        "mediations",
        "mediation_agreements",
        "aspirations",
    }

    assert expected_tables <= set(Base.metadata.tables)
    assert "clearance_id" not in Feedback.__table__.c


def test_domain_tables_use_mysql_innodb_utf8mb4_collation() -> None:
    models = (
        AuditLog,
        StoredFile,
        ReportCategory,
        Report,
        ReportAttachment,
        ReportAssignment,
        ReportStatusHistory,
        ReportMessage,
        Mediation,
        MediationAgreement,
        Aspiration,
        Feedback,
    )

    for model in models:
        mysql_options = model.__table__.dialect_options["mysql"]
        assert mysql_options["engine"] == "InnoDB"
        assert mysql_options["charset"] == "utf8mb4"
        assert mysql_options["collate"] == "utf8mb4_unicode_ci"


def test_all_erd_models_use_uuid_char36_and_utc_timestamps() -> None:
    for table in Base.metadata.tables.values():
        assert isinstance(table.c.id.type, UUIDChar36)
        assert isinstance(table.c.created_at.type, UTCDateTime)
        assert isinstance(table.c.updated_at.type, UTCDateTime)


def test_report_sensitive_columns_are_mysql_longblobs() -> None:
    for field in ("description", "related_party"):
        column_type = Report.__table__.c[field].type.load_dialect_impl(mysql.dialect())
        assert isinstance(column_type, mysql.LONGBLOB)


def test_feedback_has_rating_constraint_and_no_clearance_foreign_key() -> None:
    checks = {
        constraint.name: str(constraint.sqltext)
        for constraint in Feedback.__table__.constraints
        if isinstance(constraint, CheckConstraint)
    }

    assert checks["ck_feedbacks_rating_range"] == "rating BETWEEN 1 AND 5"
    assert all(
        foreign_key.column.table.name != "clearances"
        for column in Feedback.__table__.columns
        for foreign_key in column.foreign_keys
    )


def test_role_code_is_a_python_enum_stored_as_varchar() -> None:
    role_code = Role.__table__.c.code.type

    assert isinstance(role_code, EnumString)
    assert role_code.python_type is RoleCode
    compiled_table = str(CreateTable(Role.__table__).compile(dialect=mysql.dialect()))
    assert "code VARCHAR(50)" in compiled_table


def test_role_enum_rejects_unknown_python_values() -> None:
    with pytest.raises(ValueError):
        Role.__table__.c.code.type.process_bind_param("unknown-role", mysql.dialect())
