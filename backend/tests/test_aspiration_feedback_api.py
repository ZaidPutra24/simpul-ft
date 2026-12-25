from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from argon2 import PasswordHasher
from sqlalchemy import select

from app.core.config import settings
from app.db.seed import seed_reference_data
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role, User, UserRole
from app.modules.auth.service import create_access_token
from app.modules.simpul.enums import ReportStatus
from app.modules.simpul.models import Report
from app.modules.simpul.rate_limit import rate_limiter

_PIN_HASHER = PasswordHasher()


@pytest.fixture(autouse=True)
def isolated_settings(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "evidence_storage_dir", tmp_path / "evidence")
    monkeypatch.setattr(settings, "malware_scan_command", None)
    monkeypatch.setattr(settings, "report_rate_limit_per_ip", 100)
    monkeypatch.setattr(settings, "report_track_rate_limit_per_ip", 100)
    rate_limiter._hits.clear()
    yield
    rate_limiter._hits.clear()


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


def _create_report(
    client, *, category_code: str = "akademik", identity_mode: str = "ANONIM", headers=None
):
    data = {
        "category_code": category_code,
        "identity_mode": identity_mode,
        "description": "Uraian laporan",
        "location": "Gedung A",
        "incident_at": (datetime.now(UTC) - timedelta(hours=1)).isoformat(),
        "related_party": "Pihak terkait",
        "contact_pref": "email",
        "urgency": "normal",
    }
    res = client.post("/api/v1/simpul/reports", data=data, headers=headers or {})
    assert res.status_code == 201
    return res.json()


def _report(db_session, ticket_no: str) -> Report:
    report = db_session.scalar(select(Report).where(Report.ticket_no == ticket_no))
    assert report is not None
    return report


def test_feedback_rejected_before_report_finished(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()

    created = _create_report(database_client)
    res = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/feedback",
        headers={"X-Report-PIN": created["access_pin"]},
        json={"rating": 5, "comment": "Bagus"},
    )
    assert res.status_code == 409


def test_feedback_duplicate_rejected(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()

    created = _create_report(database_client)
    report = _report(db_session, created["ticket_no"])
    report.status = ReportStatus.SELESAI
    db_session.commit()

    first = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/feedback",
        headers={"X-Report-PIN": created["access_pin"]},
        json={"rating": 4, "comment": "Cukup baik"},
    )
    assert first.status_code == 201
    assert first.json()["rating"] == 4
    assert first.json()["report_id"] == str(report.id)

    second = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/feedback",
        headers={"X-Report-PIN": created["access_pin"]},
        json={"rating": 5, "comment": "Ubah nilai"},
    )
    assert second.status_code == 409


def test_feedback_for_anonymous_report_via_pin(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()

    created = _create_report(database_client, identity_mode="ANONIM")
    report = _report(db_session, created["ticket_no"])
    report.status = ReportStatus.SELESAI
    db_session.commit()

    res = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/feedback",
        headers={"X-Report-PIN": created["access_pin"]},
        json={"rating": 5, "comment": "Terima kasih"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["report_id"] == str(report.id)
    assert body["rating"] == 5
    assert body["service"] == "simpul_report"


def test_aspiration_flow_separate_from_report(database_client, db_session):
    seed_reference_data(db_session)
    mahasiswa = _make_user(
        db_session, nim="8301", email="mhs8@example.org", role_code=RoleCode.MAHASISWA
    )
    admin = _make_user(
        db_session, nim="8302", email="admin10@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    db_session.commit()

    created = database_client.post(
        "/api/v1/simpul/aspirations",
        headers=_auth(mahasiswa),
        json={"topic": "Fasilitas", "content": "Mohon perbaiki kursi."},
    )
    assert created.status_code == 201
    aspiration_id = created.json()["id"]
    assert created.json()["status"] == "diajukan"

    mine = database_client.get("/api/v1/simpul/aspirations/mine", headers=_auth(mahasiswa))
    assert mine.status_code == 200
    assert [a["id"] for a in mine.json()] == [aspiration_id]

    staff_list = database_client.get("/api/v1/simpul/staff/aspirations", headers=_auth(admin))
    assert staff_list.status_code == 200
    assert any(a["id"] == aspiration_id for a in staff_list.json())

    responded = database_client.patch(
        f"/api/v1/simpul/staff/aspirations/{aspiration_id}",
        headers=_auth(admin),
        json={"status": "ditanggapi", "response": "Akan ditindaklanjuti."},
    )
    assert responded.status_code == 200
    assert responded.json()["status"] == "ditanggapi"
    assert responded.json()["response"] == "Akan ditindaklanjuti."


def test_feedback_requires_access_to_report(database_client, db_session):
    seed_reference_data(db_session)
    other = _make_user(
        db_session, nim="8401", email="other10@example.org", role_code=RoleCode.MAHASISWA
    )
    db_session.commit()

    created = _create_report(database_client)
    report = _report(db_session, created["ticket_no"])
    report.status = ReportStatus.SELESAI
    db_session.commit()

    wrong_pin = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/feedback",
        headers={"X-Report-PIN": "000000"},
        json={"rating": 5},
    )
    assert wrong_pin.status_code == 401

    other_user = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/feedback",
        headers=_auth(other),
        json={"rating": 5},
    )
    assert other_user.status_code == 401


def test_aspiration_requires_staff_role_for_response(database_client, db_session):
    seed_reference_data(db_session)
    mahasiswa = _make_user(
        db_session, nim="8501", email="mhs11@example.org", role_code=RoleCode.MAHASISWA
    )
    db_session.commit()
    created = database_client.post(
        "/api/v1/simpul/aspirations",
        headers=_auth(mahasiswa),
        json={"topic": "Topik", "content": "Isi aspirasi"},
    )
    aspiration_id = created.json()["id"]
    denied = database_client.patch(
        f"/api/v1/simpul/staff/aspirations/{aspiration_id}",
        headers=_auth(mahasiswa),
        json={"status": "ditanggapi", "response": "x"},
    )
    assert denied.status_code == 403
