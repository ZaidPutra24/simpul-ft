from __future__ import annotations

import io
from datetime import UTC, datetime, timedelta

import pytest
from argon2 import PasswordHasher
from PIL import Image
from sqlalchemy import select

from app.core.config import settings
from app.db.seed import seed_reference_data
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role, User, UserRole
from app.modules.auth.service import create_access_token
from app.modules.simpul.enums import IdentityMode, ReportStatus
from app.modules.simpul.models import Report, ReportMessage, ReportStatusHistory
from app.modules.simpul.rate_limit import rate_limiter

_PIN_HASHER = PasswordHasher()


@pytest.fixture(autouse=True)
def isolated_report_settings(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "evidence_storage_dir", tmp_path / "evidence")
    monkeypatch.setattr(settings, "malware_scan_command", None)
    monkeypatch.setattr(settings, "report_rate_limit_per_ip", 100)
    monkeypatch.setattr(settings, "report_track_rate_limit_per_ip", 100)
    monkeypatch.setattr(
        settings,
        "jwt_secret_key",
        type("S", (), {"get_secret_value": lambda self: "test-secret-key-min-32-chars-long!!"})(),
    )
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


def _auth_header(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def _png_bytes() -> bytes:
    image = Image.new("RGB", (8, 8), color=(1, 2, 3))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def _report_form(**overrides) -> dict:
    data = {
        "category_code": "akademik",
        "identity_mode": IdentityMode.ANONIM.value,
        "description": "Uraian laporan",
        "location": "Gedung A",
        "incident_at": (datetime.now(UTC) - timedelta(hours=1)).isoformat(),
        "related_party": "Pihak terkait",
        "contact_pref": "email",
        "urgency": "normal",
    }
    data.update(overrides)
    return data


def _create_report(client, **overrides):
    response = client.post("/api/v1/simpul/reports", data=_report_form(**overrides))
    assert response.status_code == 201
    return response.json()


def _track(client, ticket_no: str, pin: str):
    return client.post(
        "/api/v1/simpul/reports/track",
        json={"ticket_no": ticket_no, "access_pin": pin},
    )


def test_track_wrong_pin_and_unknown_ticket_same_error(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()
    created = _create_report(database_client)

    wrong_pin = _track(database_client, created["ticket_no"], "000000")
    unknown = _track(database_client, "SFT-DOESNOTEXIST0000000000", "000000")

    assert wrong_pin.status_code == 401
    assert unknown.status_code == 401
    assert wrong_pin.json()["error"]["code"] == unknown.json()["error"]["code"]
    assert wrong_pin.json()["error"]["message"] == unknown.json()["error"]["message"]
    assert wrong_pin.json()["error"]["message"] == "Autentikasi diperlukan."


def test_track_failure_limit_blocks_repeated_attempts(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()
    created = _create_report(database_client)

    for _ in range(5):
        res = _track(database_client, created["ticket_no"], "999999")
        assert res.status_code == 401

    limited = _track(database_client, created["ticket_no"], created["access_pin"])
    assert limited.status_code == 429


def test_track_returns_session_token_and_detail_works(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()
    created = _create_report(database_client)

    tracked = _track(database_client, created["ticket_no"], created["access_pin"])
    assert tracked.status_code == 200
    body = tracked.json()
    assert body["track_session_token"]
    assert body["track_session_expires_in"] == 1800
    assert "access_pin" not in body

    detail = database_client.get(
        f"/api/v1/simpul/reports/{created['ticket_no']}",
        headers={"X-Track-Token": body["track_session_token"]},
    )
    assert detail.status_code == 200
    detail_body = detail.json()
    assert detail_body["ticket_no"] == created["ticket_no"]
    assert detail_body["status"] == "diajukan"
    assert detail_body["messages"] == []
    assert len(detail_body["timeline"]) == 1
    assert detail_body["timeline"][0]["to_status"] == "diajukan"
    assert "note" not in detail_body["timeline"][0]


def test_anonymous_reporter_message_evidence_cancel_with_track_token(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()
    created = _create_report(database_client)
    tracked = _track(database_client, created["ticket_no"], created["access_pin"]).json()
    token_header = {"X-Track-Token": tracked["track_session_token"]}

    msg = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/messages",
        headers=token_header,
        json={"body": "Saya ingin menambah info."},
    )
    assert msg.status_code == 200
    assert msg.json()["sender_type"] == "reporter"
    assert msg.json()["is_self"] is True

    evidence = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/evidence",
        headers=token_header,
        files=[("evidence", ("tambahan.png", _png_bytes(), "image/png"))],
    )
    assert evidence.status_code == 200
    assert len(evidence.json()["file_ids"]) == 1

    cancelled = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/cancel",
        headers=token_header,
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "dibatalkan"

    detail = database_client.get(
        f"/api/v1/simpul/reports/{created['ticket_no']}",
        headers=token_header,
    )
    assert detail.status_code == 200
    assert detail.json()["status"] == "dibatalkan"
    assert [m["body"] for m in detail.json()["messages"]] == ["Saya ingin menambah info."]

    # Setelah dibatalkan, tambah bukti ditolak.
    blocked = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/evidence",
        headers=token_header,
        files=[("evidence", ("lagi.png", _png_bytes(), "image/png"))],
    )
    assert blocked.status_code == 409


def test_internal_notes_never_leak_to_reporter(database_client, db_session):
    seed_reference_data(db_session)
    officer = _make_user(
        db_session, nim="5001", email="petugas@example.org", role_code=RoleCode.PETUGAS_SIMPUL
    )
    db_session.commit()
    created = _create_report(database_client)
    tracked = _track(database_client, created["ticket_no"], created["access_pin"]).json()

    report = db_session.scalar(select(Report).where(Report.ticket_no == created["ticket_no"]))
    db_session.add(
        ReportMessage(
            report_id=report.id,
            sender_id=officer.id,
            sender_type="officer",
            body="Catatan internal rahasia.",
            is_internal=True,
        )
    )
    db_session.add(
        ReportMessage(
            report_id=report.id,
            sender_id=officer.id,
            sender_type="officer",
            body="Pesan untuk pelapor.",
            is_internal=False,
        )
    )
    db_session.add(
        ReportStatusHistory(
            report_id=report.id,
            from_status=ReportStatus.DIAJUKAN,
            to_status=ReportStatus.DIVERIFIKASI,
            actor_id=officer.id,
            note="Catatan internal status.",
        )
    )
    db_session.commit()

    detail = database_client.get(
        f"/api/v1/simpul/reports/{created['ticket_no']}",
        headers={"X-Track-Token": tracked["track_session_token"]},
    )
    assert detail.status_code == 200
    body = detail.json()
    messages = body["messages"]
    assert [m["body"] for m in messages] == ["Pesan untuk pelapor."]
    assert all("is_internal" not in m for m in messages)
    assert "Catatan internal rahasia." not in str(body)
    assert "Catatan internal status." not in str(body)
    assert all("note" not in item for item in body["timeline"])


def test_logged_in_user_sees_only_own_reports_and_cannot_access_others(database_client, db_session):
    seed_reference_data(db_session)
    owner = _make_user(
        db_session, nim="5101", email="owner@example.org", role_code=RoleCode.MAHASISWA
    )
    other = _make_user(
        db_session, nim="5102", email="other@example.org", role_code=RoleCode.MAHASISWA
    )
    db_session.commit()

    created = database_client.post(
        "/api/v1/simpul/reports",
        headers=_auth_header(owner),
        data=_report_form(identity_mode=IdentityMode.TERBUKA.value),
    )
    assert created.status_code == 201
    ticket = created.json()["ticket_no"]

    mine = database_client.get("/api/v1/simpul/reports/mine", headers=_auth_header(owner))
    assert mine.status_code == 200
    assert [item["ticket_no"] for item in mine.json()] == [ticket]

    other_mine = database_client.get("/api/v1/simpul/reports/mine", headers=_auth_header(other))
    assert other_mine.status_code == 200
    assert other_mine.json() == []

    forbidden = database_client.get(
        f"/api/v1/simpul/reports/{ticket}",
        headers=_auth_header(other),
    )
    assert forbidden.status_code == 403

    owner_detail = database_client.get(
        f"/api/v1/simpul/reports/{ticket}",
        headers=_auth_header(owner),
    )
    assert owner_detail.status_code == 200
    assert owner_detail.json()["ticket_no"] == ticket


def test_cancel_only_while_diajukan(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()
    created = _create_report(database_client)
    tracked = _track(database_client, created["ticket_no"], created["access_pin"]).json()
    token_header = {"X-Track-Token": tracked["track_session_token"]}

    report = db_session.scalar(select(Report).where(Report.ticket_no == created["ticket_no"]))
    report.status = ReportStatus.DIVERIFIKASI
    db_session.commit()

    cancelled = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/cancel",
        headers=token_header,
    )
    assert cancelled.status_code == 409
