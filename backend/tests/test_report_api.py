from __future__ import annotations

import io
import re
from datetime import UTC, datetime, timedelta

import pytest
from argon2 import PasswordHasher
from PIL import Image, PngImagePlugin
from sqlalchemy import select, text

from app.core.config import settings
from app.db.seed import seed_reference_data
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role, User, UserRole
from app.modules.auth.service import create_access_token
from app.modules.files.models import StoredFile
from app.modules.simpul import report_service
from app.modules.simpul.enums import IdentityMode
from app.modules.simpul.models import Report, ReportAssignment
from app.modules.simpul.rate_limit import rate_limiter

_PIN_HASHER = PasswordHasher()
_TICKET_PATTERN = re.compile(r"^SFT-[0-9A-F]{24}$")


@pytest.fixture(autouse=True)
def isolated_report_settings(tmp_path, monkeypatch):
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


def _auth_header(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def _png_bytes(*, with_metadata: bool = False) -> bytes:
    image = Image.new("RGB", (24, 12), color=(12, 34, 56))
    buffer = io.BytesIO()
    if with_metadata:
        info = PngImagePlugin.PngInfo()
        info.add_text("Author", "Sensitive Camera Owner")
        info.add_text("GPS", "-6.2088, 106.8456")
        image.save(buffer, format="PNG", pnginfo=info)
    else:
        image.save(buffer, format="PNG")
    return buffer.getvalue()


def _report_form(**overrides) -> dict:
    data = {
        "category_code": "akademik",
        "identity_mode": IdentityMode.ANONIM.value,
        "description": "Uraian laporan yang sensitif",
        "location": "Gedung A",
        "incident_at": (datetime.now(UTC) - timedelta(hours=2)).isoformat(),
        "related_party": "Pihak terkait rahasia",
        "contact_pref": "email",
        "urgency": "normal",
    }
    data.update(overrides)
    return data


def test_report_categories_expose_rules(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()

    response = database_client.get("/api/v1/simpul/report-categories")
    assert response.status_code == 200
    categories = {item["code"]: item for item in response.json()}
    assert categories["kekerasan"]["is_sensitive"] is True
    assert categories["kekerasan"]["allow_mediation"] is False
    assert categories["kekerasan"]["allow_anonymous"] is True
    assert categories["akademik"]["is_sensitive"] is False
    assert categories["akademik"]["allow_mediation"] is True
    assert set(next(iter(categories.values()))) == {
        "code",
        "name",
        "is_sensitive",
        "allow_anonymous",
        "allow_mediation",
    }


def test_anonymous_report_untraceable_even_with_bearer_token(database_client, db_session, caplog):
    seed_reference_data(db_session)
    user = _make_user(
        db_session, nim="4001", email="anon-user@example.org", role_code=RoleCode.MAHASISWA
    )
    db_session.commit()

    with caplog.at_level("INFO"):
        response = database_client.post(
            "/api/v1/simpul/reports",
            headers=_auth_header(user),
            data=_report_form(),
            files=[("evidence", ("bukti.png", _png_bytes(with_metadata=True), "image/png"))],
        )
    assert response.status_code == 201
    created = response.json()
    assert _TICKET_PATTERN.match(created["ticket_no"])
    assert re.fullmatch(r"\d{6}", created["access_pin"])
    assert created["identity_mode"] == "ANONIM"

    report = db_session.scalar(select(Report).where(Report.ticket_no == created["ticket_no"]))
    assert report is not None
    assert report.reporter_id is None
    assert report.access_pin_hash != created["access_pin"]
    assert _PIN_HASHER.verify(report.access_pin_hash, created["access_pin"])
    assert db_session.scalar(select(Report).where(Report.reporter_id == user.id)) is None

    stored = db_session.scalars(select(StoredFile)).all()
    assert len(stored) == 1
    assert stored[0].uploaded_by is None
    raw = (settings.evidence_storage_dir / stored[0].storage_key).read_bytes()
    with Image.open(io.BytesIO(raw)) as image:
        assert "Author" not in image.info
        assert "GPS" not in image.info

    # Tidak ada IP klien di log aplikasi maupun di tabel audit.
    assert "testclient" not in caplog.text.lower()
    assert str(user.id) not in caplog.text
    assert created["ticket_no"] not in caplog.text
    audit_rows = db_session.execute(text("SELECT COUNT(*) FROM audit_logs")).scalar()
    assert audit_rows == 0


def test_anonymous_webp_with_alpha_keeps_matching_mime_type(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()

    image = Image.new("RGBA", (16, 16), color=(10, 20, 30, 128))
    buffer = io.BytesIO()
    image.save(buffer, format="WEBP")
    webp_bytes = buffer.getvalue()

    created = database_client.post(
        "/api/v1/simpul/reports",
        data=_report_form(),
        files=[("evidence", ("foto.webp", webp_bytes, "image/webp"))],
    )
    assert created.status_code == 201
    body = created.json()
    stored = db_session.scalar(select(StoredFile))
    assert stored.mime_type == "image/webp"
    assert stored.storage_key.endswith(".webp")

    download = database_client.get(
        f"/api/v1/simpul/reports/{body['ticket_no']}/evidence/{stored.id}",
        headers={"X-Report-PIN": body["access_pin"]},
    )
    assert download.status_code == 200
    assert download.headers["content-type"] == "image/webp"
    assert download.content.startswith(b"RIFF")
    assert download.content[8:12] == b"WEBP"


def test_non_anonymous_report_requires_login_and_links_reporter(database_client, db_session):
    seed_reference_data(db_session)
    user = _make_user(
        db_session, nim="4002", email="named@example.org", role_code=RoleCode.MAHASISWA
    )
    db_session.commit()

    form = _report_form(identity_mode=IdentityMode.TERBUKA.value)
    unauthenticated = database_client.post("/api/v1/simpul/reports", data=form)
    assert unauthenticated.status_code == 401

    response = database_client.post(
        "/api/v1/simpul/reports",
        headers=_auth_header(user),
        data=form,
        files=[("evidence", ("bukti.png", _png_bytes(), "image/png"))],
    )
    assert response.status_code == 201
    assert response.json()["identity_mode"] == "TERBUKA"
    report = db_session.scalar(
        select(Report).where(Report.ticket_no == response.json()["ticket_no"])
    )
    assert report.reporter_id == user.id
    stored = db_session.scalar(select(StoredFile))
    assert stored.uploaded_by == user.id


def test_sensitive_fields_encrypted_and_pin_only_returned_once(database_client, db_session):
    seed_reference_data(db_session)
    db_session.commit()

    created = database_client.post(
        "/api/v1/simpul/reports",
        data=_report_form(category_code="kekerasan"),
    )
    assert created.status_code == 201
    body = created.json()

    report = db_session.scalar(select(Report).where(Report.ticket_no == body["ticket_no"]))
    raw_description = db_session.execute(
        text("SELECT description FROM reports WHERE id = :id"), {"id": str(report.id)}
    ).scalar()
    raw_related = db_session.execute(
        text("SELECT related_party FROM reports WHERE id = :id"), {"id": str(report.id)}
    ).scalar()
    assert isinstance(raw_description, (bytes, bytearray))
    assert isinstance(raw_related, (bytes, bytearray))
    assert b"Uraian laporan" not in bytes(raw_description)
    assert b"Pihak terkait" not in bytes(raw_related)
    assert report.description == "Uraian laporan yang sensitif"
    assert report.related_party == "Pihak terkait rahasia"

    wrong = database_client.post(
        "/api/v1/simpul/reports/track",
        json={"ticket_no": body["ticket_no"], "access_pin": "000000"},
    )
    assert wrong.status_code == 401

    tracked = database_client.post(
        "/api/v1/simpul/reports/track",
        json={"ticket_no": body["ticket_no"].lower(), "access_pin": body["access_pin"]},
    )
    assert tracked.status_code == 200
    tracked_body = tracked.json()
    assert tracked_body["description"] == "Uraian laporan yang sensitif"
    assert "access_pin" not in tracked_body
    assert tracked_body["category_code"] == "kekerasan"


def test_tickets_random_and_collision_retry(database_client, db_session, monkeypatch):
    seed_reference_data(db_session)
    db_session.commit()

    tickets = []
    for _ in range(4):
        res = database_client.post("/api/v1/simpul/reports", data=_report_form())
        assert res.status_code == 201
        tickets.append(res.json()["ticket_no"])
    assert len(set(tickets)) == 4
    assert sorted(tickets) != tickets

    existing = tickets[0]
    original = report_service._generate_ticket_no
    tickets_to_try = iter([existing, "SFT-" + "A" * 24])
    monkeypatch.setattr(report_service, "_generate_ticket_no", lambda: next(tickets_to_try))

    retried = database_client.post("/api/v1/simpul/reports", data=_report_form())
    assert retried.status_code == 201
    assert retried.json()["ticket_no"] != existing
    monkeypatch.setattr(report_service, "_generate_ticket_no", original)


def test_evidence_validation_content_size_and_malware_hook(
    database_client, db_session, monkeypatch
):
    seed_reference_data(db_session)
    db_session.commit()

    fake_png = database_client.post(
        "/api/v1/simpul/reports",
        data=_report_form(),
        files=[("evidence", ("foto.png", b"not really an image", "image/png"))],
    )
    assert fake_png.status_code == 422

    executable_with_image_ext = database_client.post(
        "/api/v1/simpul/reports",
        data=_report_form(),
        files=[("evidence", ("foto.png", b"MZ\x90\x00" + b"\x00" * 64, "image/png"))],
    )
    assert executable_with_image_ext.status_code == 422

    oversized = database_client.post(
        "/api/v1/simpul/reports",
        data=_report_form(),
        files=[
            (
                "evidence",
                ("besar.png", b"\x89PNG\r\n\x1a\n" + b"0" * (20 * 1024 * 1024), "image/png"),
            )
        ],
    )
    assert oversized.status_code == 413

    monkeypatch.setattr(settings, "malware_scan_command", 'python -c "import sys; sys.exit(1)"')
    infected = database_client.post(
        "/api/v1/simpul/reports",
        data=_report_form(),
        files=[("evidence", ("foto.png", _png_bytes(), "image/png"))],
    )
    assert infected.status_code == 422


def test_evidence_download_authorization(database_client, db_session):
    seed_reference_data(db_session)
    admin = _make_user(
        db_session, nim="4010", email="admin-simpul@example.org", role_code=RoleCode.ADMIN_SIMPUL
    )
    satgas = _make_user(
        db_session, nim="4011", email="satgas@example.org", role_code=RoleCode.SATGAS_PPKPT
    )
    officer = _make_user(
        db_session, nim="4012", email="petugas@example.org", role_code=RoleCode.PETUGAS_SIMPUL
    )
    db_session.commit()

    sensitive = database_client.post(
        "/api/v1/simpul/reports",
        data=_report_form(category_code="kekerasan"),
        files=[("evidence", ("sensitif.png", _png_bytes(), "image/png"))],
    )
    assert sensitive.status_code == 201
    sensitive_body = sensitive.json()
    sensitive_file = db_session.scalar(select(StoredFile).where(StoredFile.uploaded_by.is_(None)))
    url = f"/api/v1/simpul/reports/{sensitive_body['ticket_no']}/evidence/{sensitive_file.id}"

    assert database_client.get(url, headers=_auth_header(admin)).status_code == 403
    assert database_client.get(url, headers=_auth_header(officer)).status_code == 403
    assert database_client.get(url, headers={"X-Report-PIN": "000000"}).status_code == 401

    satgas_download = database_client.get(url, headers=_auth_header(satgas))
    assert satgas_download.status_code == 200
    assert satgas_download.headers["x-content-type-options"] == "nosniff"
    assert satgas_download.content == _png_bytes()

    pin_download = database_client.get(url, headers={"X-Report-PIN": sensitive_body["access_pin"]})
    assert pin_download.status_code == 200
    assert pin_download.content == _png_bytes()

    audit_rows = db_session.execute(
        text("SELECT actor_id, action, entity, entity_id, metadata FROM audit_logs")
    ).all()
    assert len(audit_rows) == 2
    assert {row[0] for row in audit_rows} == {None, str(satgas.id)}
    assert all(row[1] == "report.evidence.download" for row in audit_rows)
    assert all(row[2] == "report" for row in audit_rows)
    assert all(row[4] in ({}, "{}") for row in audit_rows), audit_rows

    ordinary = database_client.post(
        "/api/v1/simpul/reports",
        data=_report_form(category_code="akademik"),
        files=[("evidence", ("biasa.png", _png_bytes(), "image/png"))],
    )
    assert ordinary.status_code == 201
    ordinary_report = db_session.scalar(
        select(Report).where(Report.ticket_no == ordinary.json()["ticket_no"])
    )
    ordinary_file = db_session.scalar(
        select(StoredFile).where(StoredFile.original_name == "biasa.png")
    )
    ordinary_url = (
        f"/api/v1/simpul/reports/{ordinary.json()['ticket_no']}/evidence/{ordinary_file.id}"
    )
    assert database_client.get(ordinary_url, headers=_auth_header(admin)).status_code == 200
    assert database_client.get(ordinary_url, headers=_auth_header(officer)).status_code == 403

    db_session.add(
        ReportAssignment(
            report_id=ordinary_report.id,
            officer_id=officer.id,
            assigned_by=admin.id,
        )
    )
    db_session.commit()
    assert database_client.get(ordinary_url, headers=_auth_header(officer)).status_code == 200

    # Berkas milik laporan lain tidak boleh diakses lewat tiket laporan ini.
    cross_url = (
        f"/api/v1/simpul/reports/{ordinary.json()['ticket_no']}/evidence/{sensitive_file.id}"
    )
    assert (
        database_client.get(
            cross_url, headers={"X-Report-PIN": ordinary.json()["access_pin"]}
        ).status_code
        == 404
    )


def test_track_rate_limit(database_client, db_session, monkeypatch):
    seed_reference_data(db_session)
    db_session.commit()
    monkeypatch.setattr(settings, "report_track_rate_limit_per_ip", 2)
    rate_limiter._hits.clear()

    created = database_client.post("/api/v1/simpul/reports", data=_report_form())
    payload = {"ticket_no": created.json()["ticket_no"], "access_pin": created.json()["access_pin"]}
    assert database_client.post("/api/v1/simpul/reports/track", json=payload).status_code == 200
    assert database_client.post("/api/v1/simpul/reports/track", json=payload).status_code == 200
    limited = database_client.post("/api/v1/simpul/reports/track", json=payload)
    assert limited.status_code == 429
