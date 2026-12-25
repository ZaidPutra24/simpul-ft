from datetime import UTC, datetime
from uuid import uuid4

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app.modules.auth.models import User
from app.modules.simpul.models import ReportCategory

# MySQL 8 melaporkan pelanggaran CHECK constraint sebagai OperationalError 3819.
_CONSTRAINT_VIOLATION = (IntegrityError, OperationalError)


def test_database_rejects_feedback_rating_outside_range(db_session: Session) -> None:
    with pytest.raises(_CONSTRAINT_VIOLATION):
        with db_session.begin_nested():
            db_session.execute(
                text(
                    "INSERT INTO feedbacks "
                    "(id, service, report_id, user_id, rating, comment, created_at, updated_at) "
                    "VALUES (:id, 'simpul', NULL, NULL, 6, NULL, :now, :now)"
                ),
                {"id": str(uuid4()), "now": datetime.now(UTC).replace(tzinfo=None)},
            )


def test_database_rejects_sensitive_category_that_allows_mediation(
    db_session: Session,
) -> None:
    category = ReportCategory(
        code=f"invalid-sensitive-{uuid4().hex}",
        name="Invalid sensitive category",
        is_sensitive=True,
        allow_anonymous=True,
        allow_mediation=True,
    )

    with pytest.raises(_CONSTRAINT_VIOLATION):
        with db_session.begin_nested():
            db_session.add(category)
            db_session.flush()


def test_database_requires_null_reporter_for_anonymous_identity(db_session: Session) -> None:
    category = ReportCategory(
        code=f"constraint-test-{uuid4().hex}",
        name="Constraint test",
        is_sensitive=False,
        allow_anonymous=True,
        allow_mediation=True,
    )
    user = User(
        nim_nip=f"TEST-{uuid4().hex}",
        name="Constraint Test",
        email=f"{uuid4().hex}@example.test",
        password_hash="not-a-real-hash",
        is_active=True,
    )
    db_session.add_all([category, user])
    db_session.flush()

    with pytest.raises(_CONSTRAINT_VIOLATION):
        with db_session.begin_nested():
            _insert_report(
                db_session,
                category_id=category.id,
                reporter_id=user.id,
                identity_mode="ANONIM",
                status="diajukan",
            )

    _insert_report(
        db_session,
        category_id=category.id,
        reporter_id=None,
        identity_mode="ANONIM",
        status="diajukan",
    )


def test_database_rejects_unknown_report_status(db_session: Session) -> None:
    category = ReportCategory(
        code=f"invalid-status-{uuid4().hex}",
        name="Invalid status",
        is_sensitive=False,
        allow_anonymous=True,
        allow_mediation=True,
    )
    db_session.add(category)
    db_session.flush()

    with pytest.raises(_CONSTRAINT_VIOLATION):
        with db_session.begin_nested():
            _insert_report(
                db_session,
                category_id=category.id,
                reporter_id=None,
                identity_mode="ANONIM",
                status="invalid-status",
            )


def test_database_rejects_role_outside_seeded_enum(db_session: Session) -> None:
    now = datetime.now(UTC).replace(tzinfo=None)

    with pytest.raises(_CONSTRAINT_VIOLATION):
        with db_session.begin_nested():
            db_session.execute(
                text(
                    "INSERT INTO roles (id, code, name, created_at, updated_at) "
                    "VALUES (:id, :code, :name, :created_at, :updated_at)"
                ),
                {
                    "id": str(uuid4()),
                    "code": "unauthorized_role",
                    "name": "Invalid role",
                    "created_at": now,
                    "updated_at": now,
                },
            )


def _insert_report(
    session: Session,
    *,
    category_id,
    reporter_id,
    identity_mode: str,
    status: str,
) -> None:
    now = datetime.now(UTC).replace(tzinfo=None)
    session.execute(
        text(
            "INSERT INTO reports "
            "(id, ticket_no, category_id, identity_mode, reporter_id, access_pin_hash, "
            "description, location, incident_at, related_party, contact_pref, status, urgency, "
            "first_response_at, closed_at, created_at, updated_at) "
            "VALUES (:id, :ticket_no, :category_id, :identity_mode, :reporter_id, "
            ":access_pin_hash, :description, :location, :incident_at, :related_party, "
            ":contact_pref, :status, :urgency, NULL, NULL, :created_at, :updated_at)"
        ),
        {
            "id": str(uuid4()),
            "ticket_no": f"T-{uuid4().hex}",
            "category_id": str(category_id),
            "identity_mode": identity_mode,
            "reporter_id": str(reporter_id) if reporter_id else None,
            "access_pin_hash": "not-a-real-pin-hash",
            "description": b"encrypted-test-value",
            "location": "test",
            "incident_at": now,
            "related_party": b"encrypted-test-value",
            "contact_pref": "test",
            "status": status,
            "urgency": "normal",
            "created_at": now,
            "updated_at": now,
        },
    )
