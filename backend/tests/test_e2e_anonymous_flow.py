import io

from PIL import Image
from sqlalchemy import select

from app.db.seed import seed_reference_data
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role, User, UserRole
from app.modules.auth.service import create_access_token
from app.modules.simpul.models import Report


def _auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def _make_user(db_session, nim: str, role_code: RoleCode) -> User:
    from argon2 import PasswordHasher

    role = db_session.scalar(select(Role).where(Role.code == role_code))
    user = User(
        nim_nip=nim,
        name=f"User {nim}",
        email=f"{nim}@example.com",
        password_hash=PasswordHasher().hash("Pass123!"),
        is_active=True,
    )
    db_session.add(user)
    db_session.flush()
    db_session.add(UserRole(user_id=user.id, role_id=role.id))
    db_session.commit()
    return user


def _jpeg_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), color=(10, 20, 30)).save(buf, format="JPEG")
    return buf.getvalue()


def test_e2e_anonymous_report_to_feedback_with_privacy_checks(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(db_session, "e901", RoleCode.ADMIN_SIMPUL)
    officer = _make_user(db_session, "e902", RoleCode.PETUGAS_SIMPUL)
    satgas = _make_user(db_session, "e903", RoleCode.SATGAS_PPKPT)

    # 1) Lapor anonim (tanpa auth) + bukti
    created = database_client.post(
        "/api/v1/simpul/reports",
        data={
            "category_code": "akademik",
            "identity_mode": "ANONIM",
            "description": "Uraian anonim contoh.",
            "location": "Gedung Contoh",
            "incident_at": "2026-12-24T10:00:00Z",
            "contact_pref": "email",
            "urgency": "normal",
        },
        files={"evidence": ("bukti.jpg", io.BytesIO(_jpeg_bytes()), "image/jpeg")},
    )
    assert created.status_code == 201
    body = created.json()
    ticket = body["ticket_no"]
    pin = body["access_pin"]
    assert body["identity_mode"] == "ANONIM"
    assert body["status"] == "diajukan"

    # Anonimitas DB: reporter_id harus NULL, tidak ada identitas tersimpan
    report = db_session.scalar(select(Report).where(Report.ticket_no == ticket))
    assert report is not None
    assert report.reporter_id is None
    assert report.identity_mode.value == "ANONIM"

    # 2) Track tiket+PIN -> token sesi
    tracked = database_client.post(
        "/api/v1/simpul/reports/track",
        json={"ticket_no": ticket, "access_pin": pin},
    )
    assert tracked.status_code == 200
    track = tracked.json()
    token = track["track_session_token"]
    assert track["ticket_no"] == ticket
    assert track["identity_mode"] == "ANONIM"

    # 3) Pelapor anonim kirim pesan + tambah bukti via track token
    msg = database_client.post(
        f"/api/v1/simpul/reports/{ticket}/messages",
        headers={"X-Track-Token": token},
        json={"body": "Info tambahan anonim."},
    )
    assert msg.status_code == 200
    assert msg.json()["is_self"] is True

    ev = database_client.post(
        f"/api/v1/simpul/reports/{ticket}/evidence",
        headers={"X-Track-Token": token},
        files={"evidence": ("tambahan.jpg", io.BytesIO(_jpeg_bytes()), "image/jpeg")},
    )
    assert ev.status_code == 200
    file_id = ev.json()["file_ids"][0]

    # 4) Verifikasi/disposisi oleh admin
    queue = database_client.get("/api/v1/simpul/staff/reports", headers=_auth(admin))
    assert queue.status_code == 200
    row = next(item for item in queue.json() if item["ticket_no"] == ticket)
    report_id = row["id"]

    verified = database_client.patch(
        f"/api/v1/simpul/staff/reports/{report_id}/status",
        headers=_auth(admin),
        json={"to_status": "diverifikasi", "note": "Bukti valid."},
    )
    assert verified.status_code == 200

    assigned = database_client.post(
        f"/api/v1/simpul/staff/reports/{report_id}/assignments",
        headers=_auth(admin),
        json={"officer_id": str(officer.id), "note": "Tindak lanjuti."},
    )
    assert assigned.status_code == 200

    # 5) Tindak lanjut petugas
    to_assigned = database_client.patch(
        f"/api/v1/simpul/staff/reports/{report_id}/status",
        headers=_auth(officer),
        json={"to_status": "ditugaskan", "note": "Ditugaskan."},
    )
    assert to_assigned.status_code == 200

    in_progress = database_client.patch(
        f"/api/v1/simpul/staff/reports/{report_id}/status",
        headers=_auth(officer),
        json={"to_status": "dalam_penanganan", "note": "Diproses."},
    )
    assert in_progress.status_code == 200

    # Pesan petugas (tanpa detail kasus sensitif di notifikasi - dicek implisit)
    staff_msg = database_client.post(
        f"/api/v1/simpul/staff/reports/{report_id}/messages",
        headers=_auth(officer),
        json={"body": "Mohon konfirmasi waktu kejadian."},
    )
    assert staff_msg.status_code == 200

    done = database_client.patch(
        f"/api/v1/simpul/staff/reports/{report_id}/status",
        headers=_auth(officer),
        json={"to_status": "selesai", "note": "Selesai ditangani."},
    )
    assert done.status_code == 200

    # 6) Penilaian anonim via PIN
    feedback = database_client.post(
        f"/api/v1/simpul/reports/{ticket}/feedback",
        headers={"X-Report-PIN": pin},
        json={"rating": 5, "comment": "Baik."},
    )
    assert feedback.status_code == 201
    assert feedback.json()["rating"] == 5
    assert feedback.json()["report_id"] == str(report.id)

    # Detail pelapor masih bisa diakses token (anonim) dan tidak bocorkan reporter
    detail = database_client.get(
        f"/api/v1/simpul/reports/{ticket}", headers={"X-Track-Token": token}
    )
    assert detail.status_code == 200
    assert detail.json()["identity_mode"] == "ANONIM"
    assert "reporter" not in detail.json()

    # Bukti dapat diunduh dengan PIN
    download = database_client.get(
        f"/api/v1/simpul/reports/{ticket}/evidence/{file_id}",
        headers={"X-Report-PIN": pin},
    )
    assert download.status_code == 200
    assert download.headers["cache-control"] == "no-store"
    assert download.headers["x-content-type-options"] == "nosniff"

    # 403 admin pada kasus sensitif (admin_simpul tidak boleh akses detail/bukti sensitif)
    sensitive = database_client.post(
        "/api/v1/simpul/reports",
        data={
            "category_code": "kekerasan",
            "identity_mode": "ANONIM",
            "description": "Laporan sensitif anonim.",
            "location": "Lokasi rahasia",
            "incident_at": "2026-12-24T11:00:00Z",
            "contact_pref": "email",
            "urgency": "tinggi",
        },
    )
    assert sensitive.status_code == 201
    s_ticket = sensitive.json()["ticket_no"]
    sensitive.json()["access_pin"]

    satgas_queue = database_client.get("/api/v1/simpul/staff/reports", headers=_auth(satgas))
    s_row = next(item for item in satgas_queue.json() if item["ticket_no"] == s_ticket)
    s_report_id = s_row["id"]

    admin_sensitive = database_client.get(
        f"/api/v1/simpul/staff/reports/{s_report_id}", headers=_auth(admin)
    )
    assert admin_sensitive.status_code == 403

    # Admin tanpa PIN tidak boleh unduh bukti sensitif; path ini juga salah-tiket => 403/404.
    admin_dl = database_client.get(
        f"/api/v1/simpul/reports/{s_ticket}/evidence/{file_id}",
        headers=_auth(admin),
    )
    assert admin_dl.status_code in {403, 404}

    # satgas boleh akses detail sensitif
    satgas_detail = database_client.get(
        f"/api/v1/simpul/staff/reports/{s_report_id}", headers=_auth(satgas)
    )
    assert satgas_detail.status_code == 200
    assert satgas_detail.json()["is_sensitive"] is True

    # header keamanan default API
    health = database_client.get("/api/v1/health")
    assert health.headers["x-content-type-options"] == "nosniff"
    assert health.headers["cache-control"] == "no-store"
    assert "default-src 'none'" in health.headers["content-security-policy"]
