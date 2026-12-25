from __future__ import annotations

from datetime import UTC, datetime, timedelta

from argon2 import PasswordHasher
from sqlalchemy import select

from app.db.seed import seed_reference_data
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role, User, UserRole
from app.modules.auth.service import create_access_token
from app.modules.simpul.enums import ReportStatus
from app.modules.simpul.models import Feedback, Report, ReportCategory

_PIN_HASHER = PasswordHasher()


def _make_user(db_session, *, nim: str, email: str, role_code: RoleCode) -> User:
    role = db_session.scalar(select(Role).where(Role.code == role_code))
    user = User(
        nim_nip=nim,
        name=f"User {role_code.value}",
        email=email,
        password_hash=_PIN_HASHER.hash("Rahasia123!"),
        is_active=True,
    )
    db_session.add(user)
    db_session.flush()
    db_session.add(UserRole(user_id=user.id, role_id=role.id))
    db_session.flush()
    return user


def _auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def _add_report(
    db_session,
    *,
    category_code: str,
    status: ReportStatus,
    created_at: datetime,
    first_response_at: datetime | None = None,
    closed_at: datetime | None = None,
) -> Report:
    cat = db_session.scalar(select(ReportCategory).where(ReportCategory.code == category_code))
    assert cat is not None
    report = Report(
        ticket_no=f"SFT-TEST-{category_code}-{status}-{created_at.timestamp()}-{id(object())}",
        category_id=cat.id,
        identity_mode="ANONIM",
        reporter_id=None,
        reported_user_id=None,
        access_pin_hash=_PIN_HASHER.hash("123456"),
        description="desk",
        location="lok",
        incident_at=created_at,
        related_party="pihak",
        contact_pref="email",
        status=status,
        urgency="normal",
        first_response_at=first_response_at,
        closed_at=closed_at,
    )
    # unique ticket
    import secrets

    report.ticket_no = "SFT-" + secrets.token_hex(12).upper()
    report.created_at = created_at
    report.updated_at = created_at
    db_session.add(report)
    db_session.flush()
    return report


def test_dashboard_numbers_match_seeded_data(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(
        db_session, nim="9001", email="dash1@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    db_session.commit()

    base = datetime(2026, 1, 10, 8, 0, tzinfo=UTC)
    # 2 non-sensitive akademik: 1 selesai, 1 diajukan
    r1 = _add_report(
        db_session,
        category_code="akademik",
        status=ReportStatus.SELESAI,
        created_at=base,
        first_response_at=base + timedelta(hours=2),
        closed_at=base + timedelta(hours=10),
    )
    _add_report(
        db_session,
        category_code="akademik",
        status=ReportStatus.DIAJUKAN,
        created_at=base + timedelta(days=1),
    )
    # 1 non-sensitive fasilitas ditolak
    _add_report(
        db_session,
        category_code="fasilitas",
        status=ReportStatus.DITOLAK,
        created_at=base + timedelta(days=40),
        first_response_at=base + timedelta(days=40, hours=1),
        closed_at=base + timedelta(days=40, hours=5),
    )
    # 5 sensitive (>=5) so no suppression
    for i in range(5):
        _add_report(
            db_session,
            category_code="kekerasan",
            status=ReportStatus.DIVERIFIKASI,
            created_at=base + timedelta(days=2 + i),
            first_response_at=base + timedelta(days=2 + i, hours=1),
        )

    db_session.add(
        Feedback(service="simpul_report", report_id=r1.id, user_id=None, rating=4, comment="ok")
    )
    db_session.commit()

    res = database_client.get("/api/v1/simpul/dashboard", headers=_auth(admin))
    assert res.status_code == 200
    body = res.json()

    assert body["total_reports"] == 8
    assert body["total_suppressed"] is False

    cats = {c["category_code"]: c for c in body["by_category"]}
    assert cats["akademik"]["count"] == 2
    assert cats["fasilitas"]["count"] == 1
    assert cats["administrasi"]["count"] == 0
    assert cats["layanan"]["count"] == 0
    assert cats["lainnya"]["count"] == 0
    assert cats["SENSITIVE_AGGREGATE"]["count"] == 5
    assert cats["SENSITIVE_AGGREGATE"]["suppressed"] is False

    statuses = {s["status"]: s["count"] for s in body["by_status"]}
    assert statuses["diajukan"] == 1
    assert statuses["selesai"] == 1
    assert statuses["ditolak"] == 1
    assert statuses["diverifikasi"] == 5

    assert body["followed_up_percent"] == 87.5
    assert abs(body["avg_response_hours"] - (8 / 7)) < 0.01
    assert body["avg_resolution_hours"] == 7.5
    assert body["satisfaction_avg"] == 4.0
    assert body["satisfaction_count"] == 1

    months = {t["period"]: t["count"] for t in body["trend_monthly"]}
    assert months["2026-01"] == 7
    assert months["2026-02"] == 1
    semesters = {t["period"]: t["count"] for t in body["trend_semester"]}
    assert semesters["2026-1"] == 8


def test_dashboard_privacy_suppresses_sensitive_small_counts(database_client, db_session):
    seed_reference_data(db_session)
    pimpinan = _make_user(
        db_session, nim="9002", email="dash2@example.org", role_code=RoleCode.PIMPINAN
    )
    db_session.commit()

    base = datetime(2026, 3, 1, 8, 0, tzinfo=UTC)
    # 10 non-sensitive
    for i in range(10):
        _add_report(
            db_session,
            category_code="akademik",
            status=ReportStatus.DIAJUKAN,
            created_at=base + timedelta(hours=i),
        )
    # 2 sensitive (<5) - must be suppressed
    for i in range(2):
        _add_report(
            db_session,
            category_code="perundungan",
            status=ReportStatus.DIAJUKAN,
            created_at=base + timedelta(days=1, hours=i),
        )

    db_session.commit()

    res = database_client.get("/api/v1/simpul/dashboard", headers=_auth(pimpinan))
    assert res.status_code == 200
    body = res.json()

    cats = {c["category_code"]: c for c in body["by_category"]}
    # non-sensitive still exact
    assert cats["akademik"]["count"] == 10
    # sensitive suppressed
    assert cats["SENSITIVE_AGGREGATE"]["count"] is None
    assert cats["SENSITIVE_AGGREGATE"]["suppressed"] is True

    # no totals that leak via difference
    assert body["total_reports"] is None
    assert body["total_suppressed"] is True
    assert all(row["suppressed"] is True for row in body["by_status"])
    assert all(row["count"] is None for row in body["by_status"])
    assert all(row["suppressed"] is True for row in body["trend_monthly"])
    assert all(row["suppressed"] is True for row in body["trend_semester"])
    assert body["followed_up_percent"] is None
    assert body["avg_response_hours"] is None
    assert body["avg_resolution_hours"] is None

    # ensure raw small number not present
    import json

    text = json.dumps(body)
    assert '"count": 2' not in text
    assert '"total_reports": 12' not in text

    csv = database_client.get("/api/v1/simpul/dashboard/export.csv", headers=_auth(pimpinan))
    assert csv.status_code == 200
    assert "SENSITIVE_AGGREGATE,None,True" in csv.text
    assert "total_reports,None,True" in csv.text


def test_dashboard_forbidden_for_student(database_client, db_session):
    seed_reference_data(db_session)
    mhs = _make_user(
        db_session, nim="9003", email="dash3@example.org", role_code=RoleCode.MAHASISWA
    )
    db_session.commit()
    res = database_client.get("/api/v1/simpul/dashboard", headers=_auth(mhs))
    assert res.status_code == 403
