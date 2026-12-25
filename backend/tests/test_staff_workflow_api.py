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
from app.modules.simpul.enums import ReportStatus
from app.modules.simpul.models import Report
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


def _report_id(db_session, ticket_no: str) -> UUID:
    report = db_session.scalar(select(Report).where(Report.ticket_no == ticket_no))
    assert report is not None
    return report.id


def test_sensitive_queue_hidden_from_admin_simpul_but_visible_to_satgas(
    database_client, db_session
):
    seed_reference_data(db_session)
    admin = _make_user(
        db_session, nim="7001", email="admin@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    satgas = _make_user(
        db_session, nim="7002", email="satgas@example.org", role_code=RoleCode.SATGAS_PPKPT
    )
    db_session.commit()

    sensitive = _create_report(database_client, category_code="kekerasan")
    normal = _create_report(database_client, category_code="akademik")

    admin_queue = database_client.get("/api/v1/simpul/staff/reports", headers=_auth(admin))
    assert admin_queue.status_code == 200
    tickets = [item["ticket_no"] for item in admin_queue.json()]
    assert normal["ticket_no"] in tickets
    assert sensitive["ticket_no"] not in tickets

    satgas_queue = database_client.get("/api/v1/simpul/staff/reports", headers=_auth(satgas))
    assert satgas_queue.status_code == 200
    satgas_tickets = [item["ticket_no"] for item in satgas_queue.json()]
    assert sensitive["ticket_no"] in satgas_tickets

    # Admin cannot read sensitive detail.
    sensitive_id = _report_id(db_session, sensitive["ticket_no"])
    denied = database_client.get(
        f"/api/v1/simpul/staff/reports/{sensitive_id}", headers=_auth(admin)
    )
    assert denied.status_code == 403


def test_status_state_machine_and_rejection_requires_note(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(
        db_session, nim="7101", email="admin2@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    db_session.commit()
    created = _create_report(database_client, category_code="akademik")
    rid = _report_id(db_session, created["ticket_no"])

    # Invalid transition from DIAJUKAN -> DITUGASKAN
    bad = database_client.patch(
        f"/api/v1/simpul/staff/reports/{rid}/status",
        headers=_auth(admin),
        json={"to_status": "ditugaskan", "note": "skip"},
    )
    assert bad.status_code == 409

    # DITOLAK requires note
    no_note = database_client.patch(
        f"/api/v1/simpul/staff/reports/{rid}/status",
        headers=_auth(admin),
        json={"to_status": "ditolak", "note": "   "},
    )
    assert no_note.status_code == 422

    ok = database_client.patch(
        f"/api/v1/simpul/staff/reports/{rid}/status",
        headers=_auth(admin),
        json={"to_status": "ditolak", "note": "Bukti tidak cukup"},
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["status"] == "ditolak"
    assert body["first_response_at"] is not None
    assert body["closed_at"] is not None

    # terminal: no transition out of DITOLAK
    after = database_client.patch(
        f"/api/v1/simpul/staff/reports/{rid}/status",
        headers=_auth(admin),
        json={"to_status": "diverifikasi", "note": "coba"},
    )
    assert after.status_code == 409


def test_full_happy_path_transitions(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(
        db_session, nim="7201", email="admin3@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    db_session.commit()
    created = _create_report(database_client, category_code="akademik")
    rid = _report_id(db_session, created["ticket_no"])
    h = _auth(admin)

    steps = [
        ("diverifikasi", "ok"),
        ("ditugaskan", "ok"),
        ("dalam_penanganan", "ok"),
        ("menunggu_pelapor", "ok"),
        ("dalam_penanganan", "ok"),
        ("selesai", "ok"),
        ("ditutup", "ok"),
    ]
    for to_status, note in steps:
        res = database_client.patch(
            f"/api/v1/simpul/staff/reports/{rid}/status",
            headers=h,
            json={"to_status": to_status, "note": note},
        )
        assert res.status_code == 200, (to_status, res.json())
        assert res.json()["status"] == to_status

    report = db_session.scalar(select(Report).where(Report.id == rid))
    assert report.first_response_at is not None
    assert report.closed_at is not None


def test_reported_party_cannot_be_assigned_and_cannot_access(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(
        db_session, nim="7301", email="admin4@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    officer = _make_user(
        db_session, nim="7302", email="officer@example.org", role_code=RoleCode.PETUGAS_SIMPUL
    )
    reported = _make_user(
        db_session, nim="7303", email="reported@example.org", role_code=RoleCode.PETUGAS_SIMPUL
    )
    db_session.commit()

    created = _create_report(database_client, category_code="akademik")
    rid = _report_id(db_session, created["ticket_no"])

    # mark reported user at verification
    res = database_client.patch(
        f"/api/v1/simpul/staff/reports/{rid}/status",
        headers=_auth(admin),
        json={
            "to_status": "diverifikasi",
            "note": "verifikasi",
            "reported_user_id": str(reported.id),
        },
    )
    assert res.status_code == 200
    assert res.json()["reported_user_id"] == str(reported.id)

    # cannot assign reported party
    deny = database_client.post(
        f"/api/v1/simpul/staff/reports/{rid}/assignments",
        headers=_auth(admin),
        json={"officer_id": str(reported.id)},
    )
    assert deny.status_code == 409

    ok = database_client.post(
        f"/api/v1/simpul/staff/reports/{rid}/assignments",
        headers=_auth(admin),
        json={"officer_id": str(officer.id)},
    )
    assert ok.status_code == 200

    # reported user denied access
    denied = database_client.get(f"/api/v1/simpul/staff/reports/{rid}", headers=_auth(reported))
    assert denied.status_code == 403


def test_sensitive_access_and_status_change_are_audited(database_client, db_session):
    seed_reference_data(db_session)
    satgas = _make_user(
        db_session, nim="7401", email="satgas2@example.org", role_code=RoleCode.SATGAS_PPKPT
    )
    db_session.commit()
    created = _create_report(database_client, category_code="kekerasan")
    rid = _report_id(db_session, created["ticket_no"])

    detail = database_client.get(f"/api/v1/simpul/staff/reports/{rid}", headers=_auth(satgas))
    assert detail.status_code == 200

    change = database_client.patch(
        f"/api/v1/simpul/staff/reports/{rid}/status",
        headers=_auth(satgas),
        json={"to_status": "diverifikasi", "note": "cek"},
    )
    assert change.status_code == 200

    logs = list(db_session.scalars(select(AuditLog).where(AuditLog.entity_id == rid)))
    actions = {log.action for log in logs}
    assert "report.sensitive.read" in actions
    assert "report.sensitive.status.update" in actions
    assert all(log.actor_id == satgas.id for log in logs)


def test_rahasia_identity_hidden_unless_authorized_and_opening_audited(database_client, db_session):
    seed_reference_data(db_session)
    owner = _make_user(
        db_session, nim="7501", email="owner2@example.org", role_code=RoleCode.MAHASISWA
    )
    admin = _make_user(
        db_session, nim="7502", email="admin5@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    officer = _make_user(
        db_session, nim="7503", email="officer2@example.org", role_code=RoleCode.PETUGAS_SIMPUL
    )
    satgas = _make_user(
        db_session, nim="7504", email="satgas3@example.org", role_code=RoleCode.SATGAS_PPKPT
    )
    db_session.commit()

    created = database_client.post(
        "/api/v1/simpul/reports",
        headers=_auth(owner),
        data={
            "category_code": "akademik",
            "identity_mode": "RAHASIA",
            "description": "Uraian",
            "location": "Lokasi",
            "incident_at": (datetime.now(UTC) - timedelta(hours=1)).isoformat(),
            "related_party": "Pihak",
            "contact_pref": "email",
            "urgency": "normal",
        },
    )
    assert created.status_code == 201
    rid = _report_id(db_session, created.json()["ticket_no"])

    # Admin not assigned - should not see reporter identity
    admin_detail = database_client.get(f"/api/v1/simpul/staff/reports/{rid}", headers=_auth(admin))
    assert admin_detail.status_code == 200
    assert admin_detail.json()["reporter_id"] is None

    # assign officer
    assign = database_client.post(
        f"/api/v1/simpul/staff/reports/{rid}/assignments",
        headers=_auth(admin),
        json={"officer_id": str(officer.id)},
    )
    assert assign.status_code == 200

    officer_detail = database_client.get(
        f"/api/v1/simpul/staff/reports/{rid}", headers=_auth(officer)
    )
    assert officer_detail.status_code == 200
    assert officer_detail.json()["reporter_id"] == str(owner.id)

    satgas_detail = database_client.get(
        f"/api/v1/simpul/staff/reports/{rid}", headers=_auth(satgas)
    )
    assert satgas_detail.status_code == 200
    assert satgas_detail.json()["reporter_id"] == str(owner.id)

    logs = list(
        db_session.scalars(
            select(AuditLog).where(
                AuditLog.entity_id == rid, AuditLog.action == "report.identity.view"
            )
        )
    )
    assert len(logs) >= 3


def test_all_transitions_matrix(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(
        db_session, nim="7601", email="admin6@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    db_session.commit()

    all_statuses = [
        "diajukan",
        "diverifikasi",
        "ditolak",
        "ditugaskan",
        "dalam_penanganan",
        "menunggu_pelapor",
        "selesai",
        "ditutup",
        "dibatalkan",
    ]
    allowed = {
        "diajukan": {"diverifikasi", "ditolak"},
        "diverifikasi": {"ditugaskan", "ditolak"},
        "ditugaskan": {"dalam_penanganan"},
        "dalam_penanganan": {"menunggu_pelapor", "selesai"},
        "menunggu_pelapor": {"dalam_penanganan", "selesai"},
        "selesai": {"ditutup"},
        "ditolak": set(),
        "ditutup": set(),
        "dibatalkan": set(),
    }

    def make_report_at_status(target: str) -> UUID:
        created = _create_report(database_client, category_code="akademik")
        rid = _report_id(db_session, created["ticket_no"])
        # paths to reach target
        paths = {
            "diajukan": [],
            "diverifikasi": ["diverifikasi"],
            "ditolak": ["ditolak"],
            "ditugaskan": ["diverifikasi", "ditugaskan"],
            "dalam_penanganan": ["diverifikasi", "ditugaskan", "dalam_penanganan"],
            "menunggu_pelapor": [
                "diverifikasi",
                "ditugaskan",
                "dalam_penanganan",
                "menunggu_pelapor",
            ],
            "selesai": ["diverifikasi", "ditugaskan", "dalam_penanganan", "selesai"],
            "ditutup": ["diverifikasi", "ditugaskan", "dalam_penanganan", "selesai", "ditutup"],
            "dibatalkan": None,
        }
        seq = paths[target]
        if seq is None:
            report = db_session.get(Report, rid)
            report.status = ReportStatus.DIBATALKAN
            db_session.commit()
            return rid
        for step in seq:
            payload = {"to_status": step, "note": "ok"}
            res = database_client.patch(
                f"/api/v1/simpul/staff/reports/{rid}/status", headers=_auth(admin), json=payload
            )
            assert res.status_code == 200, (target, step, res.json())
        return rid

    for from_status in all_statuses:
        for to_status in all_statuses:
            if from_status == to_status:
                continue
            rid = make_report_at_status(from_status)
            res = database_client.patch(
                f"/api/v1/simpul/staff/reports/{rid}/status",
                headers=_auth(admin),
                json={"to_status": to_status, "note": "x"},
            )
            if to_status in allowed[from_status]:
                assert res.status_code == 200, (from_status, to_status, res.json())
            else:
                assert res.status_code == 409, (from_status, to_status, res.json())


def test_cross_role_access_denied(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(
        db_session, nim="7701", email="admin7@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    mahasiswa = _make_user(
        db_session, nim="7702", email="mhs7@example.org", role_code=RoleCode.MAHASISWA
    )
    petugas = _make_user(
        db_session, nim="7703", email="petugas7@example.org", role_code=RoleCode.PETUGAS_SIMPUL
    )
    satgas = _make_user(
        db_session, nim="7704", email="satgas7@example.org", role_code=RoleCode.SATGAS_PPKPT
    )
    db_session.commit()

    sensitive = _create_report(database_client, category_code="kekerasan")
    normal = _create_report(database_client, category_code="akademik")
    sid = _report_id(db_session, sensitive["ticket_no"])
    nid = _report_id(db_session, normal["ticket_no"])

    # mahasiswa cannot access staff queue/detail
    assert (
        database_client.get("/api/v1/simpul/staff/reports", headers=_auth(mahasiswa)).status_code
        == 403
    )
    assert (
        database_client.get(
            f"/api/v1/simpul/staff/reports/{nid}", headers=_auth(mahasiswa)
        ).status_code
        == 403
    )

    # admin cannot read/update/assign sensitive
    assert (
        database_client.get(f"/api/v1/simpul/staff/reports/{sid}", headers=_auth(admin)).status_code
        == 403
    )
    assert (
        database_client.patch(
            f"/api/v1/simpul/staff/reports/{sid}/status",
            headers=_auth(admin),
            json={"to_status": "diverifikasi", "note": "x"},
        ).status_code
        == 403
    )
    assert (
        database_client.post(
            f"/api/v1/simpul/staff/reports/{sid}/assignments",
            headers=_auth(admin),
            json={"officer_id": str(satgas.id)},
        ).status_code
        == 403
    )

    # petugas not assigned cannot update normal report
    assert (
        database_client.patch(
            f"/api/v1/simpul/staff/reports/{nid}/status",
            headers=_auth(petugas),
            json={"to_status": "diverifikasi", "note": "x"},
        ).status_code
        == 403
    )
