from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from argon2 import PasswordHasher
from sqlalchemy import select

from app.core.config import settings
from app.db.seed import seed_reference_data
from app.modules.audit.models import AuditLog
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role, User, UserRole
from app.modules.auth.service import create_access_token
from app.modules.simpul.enums import MediationStatus
from app.modules.simpul.models import Mediation, Report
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


def _create_report(client, *, category_code: str = "akademik", identity_mode: str = "ANONIM"):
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
    res = client.post("/api/v1/simpul/reports", data=data)
    assert res.status_code == 201
    return res.json()


def _ticket_token(client, created: dict) -> dict[str, str]:
    res = client.post(
        "/api/v1/simpul/reports/track",
        json={"ticket_no": created["ticket_no"], "access_pin": created["access_pin"]},
    )
    assert res.status_code == 200
    return {"X-Track-Token": res.json()["track_session_token"]}


def _report_id(db_session, ticket_no: str) -> UUID:
    report = db_session.scalar(select(Report).where(Report.ticket_no == ticket_no))
    assert report is not None
    return report.id


def test_mediation_rejected_for_sensitive_category(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(
        db_session, nim="8001", email="admin8@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    owner = _make_user(
        db_session, nim="8002", email="owner8@example.org", role_code=RoleCode.MAHASISWA
    )
    db_session.commit()

    sensitive = _create_report(database_client, category_code="kekerasan")
    _report_id(db_session, sensitive["ticket_no"])

    # reporter request rejected
    token = _ticket_token(database_client, sensitive)
    res = database_client.post(
        f"/api/v1/simpul/reports/{sensitive['ticket_no']}/mediation",
        headers=token,
        json={},
    )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "http_422"

    # logged-in reporter request rejected
    owned = database_client.post(
        "/api/v1/simpul/reports",
        headers=_auth(owner),
        data={
            "category_code": "kekerasan",
            "identity_mode": "TERBUKA",
            "description": "Uraian",
            "location": "Gedung A",
            "incident_at": (datetime.now(UTC) - timedelta(hours=1)).isoformat(),
            "related_party": "Pihak",
            "contact_pref": "email",
            "urgency": "normal",
        },
    )
    assert owned.status_code == 201
    logged = database_client.post(
        f"/api/v1/simpul/reports/{owned.json()['ticket_no']}/mediation",
        headers=_auth(owner),
        json={},
    )
    assert logged.status_code == 422

    # staff schedule on sensitive mediation is impossible (no mediation), also direct check
    assert database_client.get("/api/v1/simpul/mediations", headers=_auth(admin)).json() == []


def test_mediation_rejected_when_category_does_not_allow_mediation(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()
    cats = list(database_client.get("/api/v1/simpul/report-categories").json())
    no_mediation = next(c for c in cats if not c["allow_mediation"])
    created = _create_report(database_client, category_code=no_mediation["code"])
    token = _ticket_token(database_client, created)
    res = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/mediation",
        headers=token,
        json={},
    )
    assert res.status_code == 422


def test_mediation_full_flow_and_monitoring(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(
        db_session, nim="8101", email="admin9@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    mediator = _make_user(
        db_session, nim="8102", email="mediator9@example.org", role_code=RoleCode.PETUGAS_SIMPUL
    )
    db_session.commit()

    created = _create_report(database_client)
    token = _ticket_token(database_client, created)

    req = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/mediation",
        headers=token,
        json={"note": "Mohon mediasi"},
    )
    assert req.status_code == 200
    mid = req.json()["id"]
    assert req.json()["status"] == "diajukan"
    assert req.json()["mediator_id"] is None

    future = (datetime.now(UTC) + timedelta(days=2)).isoformat()
    sched = database_client.patch(
        f"/api/v1/simpul/mediations/{mid}/schedule",
        headers=_auth(admin),
        json={
            "mediator_id": str(mediator.id),
            "scheduled_at": future,
            "place": "Ruang Mediasi 1",
            "note": "Jadwal awal",
        },
    )
    assert sched.status_code == 200
    assert sched.json()["status"] == "dijadwalkan"
    assert sched.json()["mediator_id"] == str(mediator.id)

    ongoing = database_client.patch(
        f"/api/v1/simpul/mediations/{mid}/result",
        headers=_auth(admin),
        json={"status": "berlangsung", "result_note": "Sidang dibuka"},
    )
    assert ongoing.status_code == 200

    done = database_client.patch(
        f"/api/v1/simpul/mediations/{mid}/result",
        headers=_auth(admin),
        json={"status": "selesai", "result_note": "Kesepakatan tercapai"},
    )
    assert done.status_code == 200
    assert done.json()["result_note"] == "Kesepakatan tercapai"

    past = datetime.now(UTC).date() - timedelta(days=1)
    agreement = database_client.post(
        f"/api/v1/simpul/mediations/{mid}/agreements",
        headers=_auth(admin),
        json={"content": "Pihak A mengganti rugi", "due_date": past.isoformat()},
    )
    assert agreement.status_code == 200
    aid = agreement.json()["id"]

    monitoring = database_client.get(
        "/api/v1/simpul/mediations/agreements/monitoring", headers=_auth(admin)
    )
    assert monitoring.status_code == 200
    assert [a["id"] for a in monitoring.json()] == [aid]

    updated = database_client.patch(
        f"/api/v1/simpul/mediations/{mid}/agreements/{aid}",
        headers=_auth(admin),
        json={"status": "terpenuhi"},
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "terpenuhi"

    logs = list(
        db_session.scalars(
            select(AuditLog).where(AuditLog.entity == "mediation", AuditLog.entity_id == UUID(mid))
        )
    )
    assert {log.action for log in logs} >= {
        "mediation.schedule",
        "mediation.status.update",
        "mediation.agreement.create",
        "mediation.agreement.status.update",
    }


def test_changing_report_category_to_sensitive_cancels_running_mediation(
    database_client, db_session
):
    seed_reference_data(db_session)
    super_admin = _make_user(
        db_session, nim="8201", email="super8@example.org", role_code=RoleCode.SUPER_ADMIN
    )
    db_session.commit()

    created = _create_report(database_client)
    token = _ticket_token(database_client, created)
    req = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/mediation",
        headers=token,
        json={},
    )
    assert req.status_code == 200
    mid = req.json()["id"]

    rid = _report_id(db_session, created["ticket_no"])
    change = database_client.patch(
        f"/api/v1/simpul/staff/reports/{rid}/category",
        headers=_auth(super_admin),
        params={"category_code": "kekerasan"},
    )
    assert change.status_code == 200
    assert change.json()["is_sensitive"] is True

    mediation = db_session.get(Mediation, UUID(mid))
    assert mediation.status == MediationStatus.DIBATALKAN

    logs = list(
        db_session.scalars(
            select(AuditLog).where(
                AuditLog.action == "mediation.auto_cancel_sensitive",
                AuditLog.entity_id == UUID(mid),
            )
        )
    )
    assert len(logs) == 1
    assert logs[0].actor_id == super_admin.id
