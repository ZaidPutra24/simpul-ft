import io

from sqlalchemy import select

from app.db.seed import seed_reference_data
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role, User, UserRole
from app.modules.auth.service import create_access_token


def _auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def _make_user(db_session, nim: str, role_code: RoleCode) -> User:
    from argon2 import PasswordHasher

    role = db_session.scalar(select(Role).where(Role.code == role_code))
    safe = nim.replace("@", ".").replace(":", ".")
    user = User(
        nim_nip=safe,
        name=f"User {safe}",
        email=f"{safe}@example.com",
        password_hash=PasswordHasher().hash("Pass123!"),
        is_active=True,
    )
    db_session.add(user)
    db_session.flush()
    db_session.add(UserRole(user_id=user.id, role_id=role.id))
    db_session.commit()
    return user


def _report_payload(*, category: str = "akademik", identity: str = "TERBUKA") -> dict[str, str]:
    return {
        "category_code": category,
        "identity_mode": identity,
        "description": "Uraian contoh.",
        "location": "Lokasi contoh",
        "incident_at": "2026-12-24T10:00:00Z",
        "contact_pref": "email",
        "urgency": "normal",
    }


def test_idor_evidence_download_rejects_file_from_other_ticket(database_client, db_session):
    seed_reference_data(db_session)
    u1 = _make_user(db_session, "i101", RoleCode.MAHASISWA)
    admin = _make_user(db_session, "i101a", RoleCode.ADMIN_SIMPUL)

    r1 = database_client.post("/api/v1/simpul/reports", headers=_auth(u1), data=_report_payload())
    assert r1.status_code == 201
    t1 = r1.json()["ticket_no"]

    from PIL import Image

    buf = io.BytesIO()
    Image.new("RGB", (10, 10), color=(255, 0, 0)).save(buf, format="JPEG")
    ev = database_client.post(
        f"/api/v1/simpul/reports/{t1}/evidence",
        headers=_auth(u1),
        files={"evidence": ("bukti.jpg", io.BytesIO(buf.getvalue()), "image/jpeg")},
    )
    assert ev.status_code == 200
    fid1 = ev.json()["file_ids"][0]

    r2 = database_client.post("/api/v1/simpul/reports", headers=_auth(u1), data=_report_payload())
    t2 = r2.json()["ticket_no"]

    # admin berwenang untuk non-sensitif, tapi file bukan milik tiket ini => 404
    bad = database_client.get(f"/api/v1/simpul/reports/{t2}/evidence/{fid1}", headers=_auth(admin))
    assert bad.status_code == 404


def test_idor_mediation_agreement_update_rejects_other_mediation(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(db_session, "i901", RoleCode.ADMIN_SIMPUL)
    officer = _make_user(db_session, "i902", RoleCode.PETUGAS_SIMPUL)
    u1 = _make_user(db_session, "i103", RoleCode.MAHASISWA)

    rep1 = database_client.post(
        "/api/v1/simpul/reports", headers=_auth(u1), data=_report_payload()
    ).json()
    med1 = database_client.post(
        f"/api/v1/simpul/reports/{rep1['ticket_no']}/mediation",
        headers=_auth(u1),
        json={"note": "m1"},
    ).json()
    # schedule so agreement allowed
    sched = database_client.patch(
        f"/api/v1/simpul/mediations/{med1['id']}/schedule",
        headers=_auth(admin),
        json={
            "mediator_id": str(officer.id),
            "scheduled_at": "2026-12-27T14:00:00Z",
            "place": "Ruang Rapat",
            "note": "ok",
        },
    )
    assert sched.status_code == 200
    agr1 = database_client.post(
        f"/api/v1/simpul/mediations/{med1['id']}/agreements",
        headers=_auth(admin),
        json={"content": "a1", "due_date": "2026-12-31"},
    ).json()

    rep2 = database_client.post(
        "/api/v1/simpul/reports", headers=_auth(u1), data=_report_payload()
    ).json()
    med2 = database_client.post(
        f"/api/v1/simpul/reports/{rep2['ticket_no']}/mediation",
        headers=_auth(u1),
        json={"note": "m2"},
    ).json()

    bad = database_client.patch(
        f"/api/v1/simpul/mediations/{med2['id']}/agreements/{agr1['id']}",
        headers=_auth(admin),
        json={"status": "terpenuhi"},
    )
    assert bad.status_code == 404


def test_idor_notification_read_rejects_other_user(database_client, db_session):
    seed_reference_data(db_session)
    u1 = _make_user(db_session, "i201", RoleCode.MAHASISWA)
    u2 = _make_user(db_session, "i202", RoleCode.MAHASISWA)
    # create notification directly
    from app.modules.notifications.service import NotificationService

    NotificationService(db_session).notify({u1.id}, "status_changed")
    db_session.commit()
    notif_id = database_client.get("/api/v1/notifications", headers=_auth(u1)).json()[0]["id"]

    bad = database_client.patch(f"/api/v1/notifications/{notif_id}/read", headers=_auth(u2))
    assert bad.status_code == 404


def test_idor_sensitive_report_detail_forbidden_for_admin_simpul(database_client, db_session):
    seed_reference_data(db_session)
    reporter = _make_user(db_session, "i301", RoleCode.MAHASISWA)
    admin = _make_user(db_session, "i302", RoleCode.ADMIN_SIMPUL)
    satgas = _make_user(db_session, "i303", RoleCode.SATGAS_PPKPT)

    created = database_client.post(
        "/api/v1/simpul/reports",
        headers=_auth(reporter),
        data=_report_payload(category="kekerasan", identity="RAHASIA"),
    ).json()
    # find report id via satgas queue
    queue = database_client.get("/api/v1/simpul/staff/reports", headers=_auth(satgas))
    assert queue.status_code == 200
    row = next(item for item in queue.json() if item["ticket_no"] == created["ticket_no"])
    report_id = row["id"]

    admin_detail = database_client.get(
        f"/api/v1/simpul/staff/reports/{report_id}", headers=_auth(admin)
    )
    assert admin_detail.status_code == 403

    satgas_detail = database_client.get(
        f"/api/v1/simpul/staff/reports/{report_id}", headers=_auth(satgas)
    )
    assert satgas_detail.status_code == 200
    # RAHASIA: admin_simpul diblokir total (403 di atas); satgas berwenang boleh akses.


def test_idor_user_endpoints_require_super_admin(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(db_session, "i401", RoleCode.ADMIN_SIMPUL)
    super_admin = _make_user(db_session, "i402", RoleCode.SUPER_ADMIN)

    users = database_client.get("/api/v1/users", headers=_auth(admin))
    assert users.status_code == 403
    users_ok = database_client.get("/api/v1/users", headers=_auth(super_admin))
    assert users_ok.status_code == 200
    target_id = users_ok.json()[0]["id"]
    detail = database_client.get(f"/api/v1/users/{target_id}", headers=_auth(admin))
    assert detail.status_code == 403
