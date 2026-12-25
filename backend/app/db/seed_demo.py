"""Data demo palsu khusus environment development (TIDAK untuk produksi).

Jalankan: `python -m app.db.seed_demo` dari direktori `backend`.
Membutuhkan `APP_ENV=development`, `DEV_SEED_PASSWORD`, dan keyring enkripsi aktif di `.env`.
Semua uraian bersifat fiktif dan ditandai `[CONTOH]`; tidak memakai data asli mahasiswa
maupun nomor kontak rekaan. Tidak menghapus data pengguna yang sudah ada.
"""

from __future__ import annotations

import secrets
from datetime import UTC, datetime, timedelta

from argon2 import PasswordHasher
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.encryption import AESGCMKeyRing, EncryptionError
from app.db.seed import seed_development_accounts, seed_reference_data
from app.db.session import SessionLocal
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role, User, UserRole
from app.modules.notifications.service import NotificationService
from app.modules.simpul.enums import (
    AspirationStatus,
    IdentityMode,
    MediationAgreementStatus,
    MediationStatus,
    ReportStatus,
)
from app.modules.simpul.models import (
    Aspiration,
    Feedback,
    Mediation,
    MediationAgreement,
    Report,
    ReportAssignment,
    ReportCategory,
    ReportMessage,
    ReportStatusHistory,
)
from app.modules.simpul.report_service import _response_due_at

_PIN_HASHER = PasswordHasher()
_DEMO_CONTACT_PREF = "demo"
_MARKER = "[CONTOH]"


def _require_development() -> None:
    if settings.app_env.lower() != "development":
        raise RuntimeError("seed_demo hanya boleh dijalankan dengan APP_ENV=development.")
    if settings.dev_seed_password is None:
        raise ValueError("DEV_SEED_PASSWORD wajib diatur di .env untuk seed_demo.")
    try:
        AESGCMKeyRing.from_base64(
            settings.encryption_keys,
            settings.encryption_active_key_id,
        )
    except EncryptionError:
        raise ValueError(
            "ENCRYPTION_KEYS / ENCRYPTION_ACTIVE_KEY_ID wajib dikonfigurasi untuk seed_demo."
        ) from None


def _role_user(session: Session, code: RoleCode) -> User:
    role = session.scalar(select(Role).where(Role.code == code))
    assert role is not None
    user = session.scalar(
        select(User)
        .join(UserRole, UserRole.user_id == User.id)
        .where(UserRole.role_id == role.id, User.is_active.is_(True))
        .order_by(User.created_at)
    )
    if user is None:
        raise RuntimeError(f"Akun uji untuk peran {code.value} tidak ditemukan.")
    return user


def _category(session: Session, code: str) -> ReportCategory:
    category = session.scalar(select(ReportCategory).where(ReportCategory.code == code))
    if category is None:
        raise RuntimeError(f"Kategori {code} belum di-seed.")
    return category


def _new_pin() -> tuple[str, str]:
    pin = f"{secrets.randbelow(1_000_000):06d}"
    return pin, _PIN_HASHER.hash(pin)


def _ticket_no() -> str:
    return f"SFT-{secrets.token_hex(12).upper()}"


def _make_report(
    session: Session,
    *,
    category_code: str,
    identity_mode: IdentityMode,
    description: str,
    location: str,
    status: ReportStatus,
    urgency: str = "normal",
    reporter: User | None = None,
    created_at: datetime | None = None,
) -> tuple[Report, str]:
    category = _category(session, category_code)
    created = created_at or datetime.now(UTC)
    pin, pin_hash = _new_pin()
    reporter_id = reporter.id if identity_mode != IdentityMode.ANONIM else None
    report = Report(
        ticket_no=_ticket_no(),
        category_id=category.id,
        identity_mode=identity_mode,
        reporter_id=reporter_id,
        access_pin_hash=pin_hash,
        description=f"{_MARKER} {description}",
        location=location,
        incident_at=created - timedelta(hours=2),
        related_party=f"{_MARKER} Pihak terkait fiktif.",
        contact_pref=_DEMO_CONTACT_PREF,
        status=status,
        urgency=urgency,
        first_response_at=created + timedelta(minutes=30)
        if status not in {ReportStatus.DIAJUKAN, ReportStatus.DIVERIFIKASI}
        else None,
        response_due_at=_response_due_at(category.is_sensitive, created),
        closed_at=(
            created + timedelta(days=2)
            if status in {ReportStatus.SELESAI, ReportStatus.DITUTUP}
            else None
        ),
        created_at=created,
        updated_at=created,
    )
    session.add(report)
    session.flush()
    session.add(
        ReportStatusHistory(
            report_id=report.id,
            from_status=None,
            to_status=ReportStatus.DIAJUKAN,
            actor_id=reporter_id,
            note="Laporan contoh dibuat (development).",
            created_at=created,
            updated_at=created,
        )
    )
    return report, pin


def _status_history(
    session: Session,
    report: Report,
    *,
    from_status: ReportStatus,
    to_status: ReportStatus,
    actor: User,
    at: datetime,
) -> None:
    session.add(
        ReportStatusHistory(
            report_id=report.id,
            from_status=from_status,
            to_status=to_status,
            actor_id=actor.id,
            note="Tindak lanjut contoh (development).",
            created_at=at,
            updated_at=at,
        )
    )


def run_seed_demo() -> None:
    _require_development()
    demo_session = SessionLocal()
    notifier = NotificationService(demo_session)
    try:
        with SessionLocal.begin() as session:
            seed_reference_data(session)
            seed_development_accounts(session, settings.dev_seed_password.get_secret_value())

            if session.scalar(select(Report.id).where(Report.contact_pref == _DEMO_CONTACT_PREF)):
                raise RuntimeError(
                    "Data demo sudah ada di database (contact_pref=demo). "
                    "Hentikan seed_demo agar tidak menduplikasi data; gunakan database development "
                    "kosong bila ingin mengulang."
                )

            mahasiswa = _role_user(session, RoleCode.MAHASISWA)
            admin = _role_user(session, RoleCode.ADMIN_SIMPUL)
            petugas = _role_user(session, RoleCode.PETUGAS_SIMPUL)
            satgas = _role_user(session, RoleCode.SATGAS_PPKPT)

            now = datetime.now(UTC)
            pins: list[tuple[str, str]] = []

            # 1) Anonim baru — siap dilacak dengan tiket+PIN dan dibatalkan/diproses.
            r_anonim, pin = _make_report(
                session,
                category_code="akademik",
                identity_mode=IdentityMode.ANONIM,
                description="Uraian contoh untuk penilaian akademik.",
                location="Gedung Contoh A, Ruang 101",
                status=ReportStatus.DIAJUKAN,
                created_at=now - timedelta(hours=1),
            )
            pins.append((r_anonim.ticket_no, pin))

            # 2) TERBUKA, sedang ditangani + pesan + penugasan.
            r_proses, pin = _make_report(
                session,
                category_code="fasilitas",
                identity_mode=IdentityMode.TERBUKA,
                description="Uraian contoh fasilitas ruang kelas.",
                location="Gedung Contoh B",
                status=ReportStatus.DALAM_PENANGANAN,
                reporter=mahasiswa,
                created_at=now - timedelta(days=2),
            )
            pins.append((r_proses.ticket_no, pin))
            for from_s, to_s, actor, delta in (
                (ReportStatus.DIAJUKAN, ReportStatus.DIVERIFIKASI, admin, timedelta(hours=2)),
                (ReportStatus.DIVERIFIKASI, ReportStatus.DITUGASKAN, admin, timedelta(hours=3)),
                (
                    ReportStatus.DITUGASKAN,
                    ReportStatus.DALAM_PENANGANAN,
                    petugas,
                    timedelta(hours=5),
                ),
            ):
                _status_history(
                    session,
                    r_proses,
                    from_status=from_s,
                    to_status=to_s,
                    actor=actor,
                    at=now - timedelta(days=2) + delta,
                )
            session.add(
                ReportAssignment(
                    report_id=r_proses.id,
                    officer_id=petugas.id,
                    assigned_by=admin.id,
                    assigned_at=now - timedelta(days=2) + timedelta(hours=3),
                )
            )
            session.add(
                ReportMessage(
                    report_id=r_proses.id,
                    sender_id=mahasiswa.id,
                    sender_type="reporter",
                    body=f"{_MARKER} Pesan contoh dari pelapor.",
                    is_internal=False,
                )
            )
            session.add(
                ReportMessage(
                    report_id=r_proses.id,
                    sender_id=petugas.id,
                    sender_type="officer",
                    body=f"{_MARKER} Pesan contoh dari petugas.",
                    is_internal=False,
                )
            )

            # 3) RAHASIA selesai + mediasi + kesepakatan + penilaian.
            r_selesai, pin = _make_report(
                session,
                category_code="layanan",
                identity_mode=IdentityMode.RAHASIA,
                description="Uraian contoh layanan administrasi.",
                location="Gedung Contoh C",
                status=ReportStatus.SELESAI,
                reporter=mahasiswa,
                created_at=now - timedelta(days=6),
            )
            pins.append((r_selesai.ticket_no, pin))
            for from_s, to_s, actor, delta in (
                (ReportStatus.DIAJUKAN, ReportStatus.DIVERIFIKASI, admin, timedelta(hours=2)),
                (ReportStatus.DIVERIFIKASI, ReportStatus.DITUGASKAN, admin, timedelta(hours=3)),
                (
                    ReportStatus.DITUGASKAN,
                    ReportStatus.DALAM_PENANGANAN,
                    petugas,
                    timedelta(hours=4),
                ),
                (ReportStatus.DALAM_PENANGANAN, ReportStatus.SELESAI, petugas, timedelta(days=1)),
            ):
                _status_history(
                    session,
                    r_selesai,
                    from_status=from_s,
                    to_status=to_s,
                    actor=actor,
                    at=now - timedelta(days=6) + delta,
                )
            mediation = Mediation(
                report_id=r_selesai.id,
                mediator_id=petugas.id,
                scheduled_at=now - timedelta(days=3),
                place="Ruang Contoh Dekanat",
                status=MediationStatus.SELESAI,
                result_note=f"{_MARKER} Hasil mediasi contoh.",
            )
            session.add(mediation)
            session.flush()
            session.add(
                MediationAgreement(
                    mediation_id=mediation.id,
                    content=f"{_MARKER} Kesepakatan contoh.",
                    due_date=(now + timedelta(days=3)).date(),
                    status=MediationAgreementStatus.TERPENUHI,
                )
            )
            session.add(
                Feedback(
                    service="simpul_report",
                    report_id=r_selesai.id,
                    user_id=None,
                    rating=4,
                    comment=f"{_MARKER} Penilaian contoh.",
                )
            )

            # 4) Enam laporan sensitif anonim agar agregat SENSITIVE_AGGREGATE >= 5.
            sensitive_codes = ("kekerasan", "perundungan", "diskriminasi")
            for index in range(6):
                category_code = sensitive_codes[index % len(sensitive_codes)]
                status = (
                    ReportStatus.DIVERIFIKASI
                    if index < 2
                    else ReportStatus.DALAM_PENANGANAN
                    if index < 4
                    else ReportStatus.SELESAI
                )
                report, pin = _make_report(
                    session,
                    category_code=category_code,
                    identity_mode=IdentityMode.ANONIM,
                    description=f"Uraian contoh kasus sensitif #{index + 1}.",
                    location=f"Lokasi Contoh {index + 1}",
                    status=status,
                    urgency="tinggi" if index == 0 else "normal",
                    created_at=now - timedelta(days=index + 1),
                )
                pins.append((report.ticket_no, pin))

            # 5) Aspirasi contoh.
            session.add(
                Aspiration(
                    user_id=mahasiswa.id,
                    topic=f"{_MARKER} Saran fasilitas",
                    content=f"{_MARKER} Usulan perbaikan ruang contoh.",
                    status=AspirationStatus.DITANGGAPI,
                    response=f"{_MARKER} Tanggapan contoh dari admin.",
                )
            )
            session.add(
                Aspiration(
                    user_id=mahasiswa.id,
                    topic=f"{_MARKER} Saran layanan",
                    content=f"{_MARKER} Usulan penyederhanaan prosedur contoh.",
                    status=AspirationStatus.DIAJUKAN,
                )
            )

            session.flush()
            notifier.notify({admin.id}, "assignment")
            notifier.notify({mahasiswa.id}, "status_changed")
            notifier.notify({satgas.id}, "response_target_breach")
            demo_session.commit()
    finally:
        demo_session.close()

    print("Seed demo selesai (DEVELOPMENT ONLY). Password akun uji: DEV_SEED_PASSWORD di .env.")
    print("Akun uji: DEV-MAHASISWA, DEV-ADMIN_SIMPUL, DEV-PETUGAS_SIMPUL, DEV-SATGAS_PPKPT,")
    print("          DEV-PIMPINAN, DEV-AUDITOR, DEV-SUPER_ADMIN (email dev-<peran>@example.test).")
    print("Tiket dan PIN demo (PIN hanya tercetak di sini):")
    for ticket_no, pin in pins:
        print(f"  {ticket_no} -> {pin}")


if __name__ == "__main__":
    run_seed_demo()
