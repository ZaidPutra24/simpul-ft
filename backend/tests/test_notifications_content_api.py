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
from app.modules.notifications.check_response_targets import check_response_targets
from app.modules.notifications.models import ContentPage, Notification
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
    client, *, category_code: str = "akademik", identity_mode: str = "TERBUKA", headers=None
):
    data = {
        "category_code": category_code,
        "identity_mode": identity_mode,
        "description": "Uraian rahasia kasus khusus",
        "location": "Gedung Rahasia 99",
        "incident_at": (datetime.now(UTC) - timedelta(hours=1)).isoformat(),
        "related_party": "Pihak Terkait Unik",
        "contact_pref": "email",
        "urgency": "normal",
    }
    res = client.post("/api/v1/simpul/reports", data=data, headers=headers or {})
    assert res.status_code == 201
    return res.json()


def _ticket_token(client, created: dict) -> dict[str, str]:
    res = client.post(
        "/api/v1/simpul/reports/track",
        json={"ticket_no": created["ticket_no"], "access_pin": created["access_pin"]},
    )
    assert res.status_code == 200
    return {"X-Track-Token": res.json()["track_session_token"]}


def _report_row(db_session, ticket_no: str) -> Report:
    report = db_session.scalar(select(Report).where(Report.ticket_no == ticket_no))
    assert report is not None
    return report


def _notifications(db_session, user: User) -> list[Notification]:
    return list(
        db_session.scalars(
            select(Notification)
            .where(Notification.user_id == user.id)
            .order_by(Notification.created_at.asc(), Notification.id.asc())
        )
    )


def _assert_no_case_details(notification: Notification, created: dict) -> None:
    haystack = f"{notification.title} {notification.body}"
    for secret in (
        created["ticket_no"],
        "Uraian rahasia kasus khusus",
        "Gedung Rahasia 99",
        "Pihak Terkait Unik",
    ):
        assert secret not in haystack


def test_notifications_are_generic_and_private_per_user(database_client, db_session):
    seed_reference_data(db_session)
    owner = _make_user(
        db_session, nim="9001", email="owner9@example.org", role_code=RoleCode.MAHASISWA
    )
    admin = _make_user(
        db_session, nim="9002", email="admin9@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    other = _make_user(
        db_session, nim="9003", email="other9@example.org", role_code=RoleCode.MAHASISWA
    )
    db_session.commit()

    created = _create_report(database_client, headers=_auth(owner))
    rid = _report_row(db_session, created["ticket_no"]).id

    res = database_client.patch(
        f"/api/v1/simpul/staff/reports/{rid}/status",
        headers=_auth(admin),
        json={"to_status": "diverifikasi", "note": "Catatan internal"},
    )
    assert res.status_code == 200

    rows = _notifications(db_session, owner)
    assert len(rows) == 1
    assert rows[0].type == "status_changed"
    _assert_no_case_details(rows[0], created)
    assert _notifications(db_session, admin) == []
    assert _notifications(db_session, other) == []

    listed = database_client.get("/api/v1/notifications", headers=_auth(owner))
    assert listed.status_code == 200
    assert [item["id"] for item in listed.json()] == [str(rows[0].id)]
    assert listed.json()[0]["is_read"] is False

    count = database_client.get("/api/v1/notifications/unread-count", headers=_auth(owner))
    assert count.status_code == 200
    assert count.json() == {"unread_count": 1}

    # Other user cannot mark owner notification as read.
    denied = database_client.patch(f"/api/v1/notifications/{rows[0].id}/read", headers=_auth(other))
    assert denied.status_code == 404

    read = database_client.patch(f"/api/v1/notifications/{rows[0].id}/read", headers=_auth(owner))
    assert read.status_code == 200
    assert read.json()["is_read"] is True
    assert database_client.get(
        "/api/v1/notifications/unread-count", headers=_auth(owner)
    ).json() == {"unread_count": 0}

    unauthenticated = database_client.get("/api/v1/notifications")
    assert unauthenticated.status_code == 401


def test_notifications_triggered_by_message_assignment_and_mediation(database_client, db_session):
    seed_reference_data(db_session)
    owner = _make_user(
        db_session, nim="9011", email="owner11@example.org", role_code=RoleCode.MAHASISWA
    )
    admin = _make_user(
        db_session, nim="9012", email="admin11@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    officer = _make_user(
        db_session, nim="9013", email="officer11@example.org", role_code=RoleCode.PETUGAS_SIMPUL
    )
    mediator = _make_user(
        db_session, nim="9014", email="mediator11@example.org", role_code=RoleCode.PETUGAS_SIMPUL
    )
    db_session.commit()

    created = _create_report(database_client, headers=_auth(owner))
    token = _ticket_token(database_client, created)
    rid = _report_row(db_session, created["ticket_no"]).id

    msg = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/messages",
        headers=token,
        json={"body": "Pesan rahasia pelapor"},
    )
    assert msg.status_code == 200
    admin_notifs = _notifications(db_session, admin)
    assert [n.type for n in admin_notifs] == ["new_message"]
    _assert_no_case_details(admin_notifs[0], created)

    assign = database_client.post(
        f"/api/v1/simpul/staff/reports/{rid}/assignments",
        headers=_auth(admin),
        json={"officer_id": str(officer.id), "note": "Tugaskan"},
    )
    assert assign.status_code == 200
    officer_notifs = _notifications(db_session, officer)
    assert [n.type for n in officer_notifs] == ["assignment"]
    _assert_no_case_details(officer_notifs[0], created)

    staff_msg = database_client.post(
        f"/api/v1/simpul/staff/reports/{rid}/messages",
        headers=_auth(admin),
        json={"body": "Tanggapan petugas"},
    )
    assert staff_msg.status_code == 200
    owner_notifs = _notifications(db_session, owner)
    assert [n.type for n in owner_notifs] == ["new_message"]
    _assert_no_case_details(owner_notifs[0], created)

    mediation_req = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/mediation",
        headers=token,
        json={"note": "Mohon mediasi"},
    )
    assert mediation_req.status_code == 200
    mid = mediation_req.json()["id"]
    schedule = database_client.patch(
        f"/api/v1/simpul/mediations/{mid}/schedule",
        headers=_auth(admin),
        json={
            "mediator_id": str(mediator.id),
            "scheduled_at": (datetime.now(UTC) + timedelta(days=2)).isoformat(),
            "place": "Ruang 1",
            "note": "Jadwal awal",
        },
    )
    assert schedule.status_code == 200
    mediator_notifs = _notifications(db_session, mediator)
    assert [n.type for n in mediator_notifs] == ["mediation_scheduled"]
    _assert_no_case_details(mediator_notifs[0], created)
    assert (
        len([n for n in _notifications(db_session, owner) if n.type == "mediation_scheduled"]) == 1
    )


def test_cancel_report_notifies_assigned_officers_generically(database_client, db_session):
    seed_reference_data(db_session)
    owner = _make_user(
        db_session, nim="9041", email="owner41@example.org", role_code=RoleCode.MAHASISWA
    )
    admin = _make_user(
        db_session, nim="9042", email="admin41@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    officer = _make_user(
        db_session, nim="9043", email="officer41@example.org", role_code=RoleCode.PETUGAS_SIMPUL
    )
    db_session.commit()

    created = _create_report(database_client, headers=_auth(owner))
    rid = _report_row(db_session, created["ticket_no"]).id
    assign = database_client.post(
        f"/api/v1/simpul/staff/reports/{rid}/assignments",
        headers=_auth(admin),
        json={"officer_id": str(officer.id)},
    )
    assert assign.status_code == 200

    cancelled = database_client.post(
        f"/api/v1/simpul/reports/{created['ticket_no']}/cancel",
        headers=_auth(owner),
    )
    assert cancelled.status_code == 200
    officer_notifs = _notifications(db_session, officer)
    assert [n.type for n in officer_notifs] == ["assignment", "status_changed"]
    _assert_no_case_details(officer_notifs[-1], created)


def test_response_target_deadlines_and_cron_breach_notification(database_client, db_session):
    seed_reference_data(db_session)
    owner = _make_user(
        db_session, nim="9021", email="owner21@example.org", role_code=RoleCode.MAHASISWA
    )
    admin = _make_user(
        db_session, nim="9022", email="admin21@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    satgas = _make_user(
        db_session, nim="9023", email="satgas21@example.org", role_code=RoleCode.SATGAS_PPKPT
    )
    db_session.commit()

    normal = _create_report(database_client, category_code="akademik", headers=_auth(owner))
    sensitive = _create_report(database_client, category_code="kekerasan", headers=_auth(owner))
    normal_row = _report_row(db_session, normal["ticket_no"])
    sensitive_row = _report_row(db_session, sensitive["ticket_no"])

    assert normal_row.response_due_at is not None
    assert sensitive_row.response_due_at is not None
    # 3 weekdays for non-sensitive (weekends excluded).
    expected_normal = normal_row.created_at
    remaining = 3
    while remaining > 0:
        expected_normal += timedelta(days=1)
        if expected_normal.weekday() < 5:
            remaining -= 1
    assert abs((normal_row.response_due_at - expected_normal).total_seconds()) < 2
    # 1 x 24 hours for sensitive.
    assert sensitive_row.response_due_at - sensitive_row.created_at == timedelta(hours=24)

    past = datetime.now(UTC) - timedelta(hours=1)
    normal_row.response_due_at = past
    sensitive_row.response_due_at = past
    db_session.commit()

    assert check_response_targets(db_session) == 2
    admin_notifs = _notifications(db_session, admin)
    satgas_notifs = _notifications(db_session, satgas)
    assert [n.type for n in admin_notifs] == ["response_target_breach"]
    assert [n.type for n in satgas_notifs] == ["response_target_breach"]
    _assert_no_case_details(admin_notifs[0], normal)
    _assert_no_case_details(satgas_notifs[0], sensitive)
    assert _notifications(db_session, owner) == []

    # Idempotent: cron rerun does not duplicate breach notifications.
    assert check_response_targets(db_session) == 0
    assert len(_notifications(db_session, admin)) == 1
    assert len(_notifications(db_session, satgas)) == 1

    # First response clears target and prevents future breach notification.
    normal_row.first_response_at = datetime.now(UTC)
    normal_row.response_due_at = datetime.now(UTC) - timedelta(hours=2)
    normal_row.response_breach_notified_at = None
    db_session.commit()
    assert check_response_targets(db_session) == 0
    assert len(_notifications(db_session, admin)) == 1


def test_content_pages_placeholder_and_admin_only_update(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(
        db_session, nim="9031", email="admin31@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    officer = _make_user(
        db_session, nim="9032", email="officer31@example.org", role_code=RoleCode.PETUGAS_SIMPUL
    )
    db_session.commit()

    pages = database_client.get("/api/v1/simpul/content")
    assert pages.status_code == 200
    codes = {item["code"] for item in pages.json()}
    assert codes == {"panduan", "hak_korban", "prosedur", "kontak_pendampingan"}
    assert all("[PLACEHOLDER" not in item["body"] and item["body"].strip() for item in pages.json())

    contact = database_client.get("/api/v1/simpul/content/kontak_pendampingan")
    assert contact.status_code == 200
    assert "Kelola Konten" in contact.json()["body"]

    denied = database_client.put(
        "/api/v1/simpul/staff/content/panduan",
        headers=_auth(officer),
        json={"title": "Panduan", "body": "Isi baru"},
    )
    assert denied.status_code == 403

    updated = database_client.put(
        "/api/v1/simpul/staff/content/panduan",
        headers=_auth(admin),
        json={"title": "Panduan Resmi", "body": "Teks resmi dari admin."},
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Panduan Resmi"
    assert updated.json()["updated_by"] == str(admin.id)

    page = db_session.scalar(select(ContentPage).where(ContentPage.code == "panduan"))
    assert page is not None
    assert page.body == "Teks resmi dari admin."

    unknown = database_client.get("/api/v1/simpul/content/tidak_ada")
    assert unknown.status_code == 404
