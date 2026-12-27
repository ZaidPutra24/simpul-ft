from argon2 import PasswordHasher
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import SessionLocal
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role, StudyProgram, User, UserRole
from app.modules.simpul.models import ReportCategory

ROLES: tuple[tuple[RoleCode, str], ...] = (
    (RoleCode.MAHASISWA, "Mahasiswa"),
    (RoleCode.ADMIN_SIMPUL, "Admin SIMPUL"),
    (RoleCode.PETUGAS_SIMPUL, "Petugas SIMPUL"),
    (RoleCode.SATGAS_PPKPT, "Satgas PPKPT"),
    (RoleCode.PIMPINAN, "Pimpinan"),
    (RoleCode.AUDITOR, "Auditor"),
    (RoleCode.SUPER_ADMIN, "Super Admin"),
)

STUDY_PROGRAMS: tuple[tuple[str, str], ...] = (
    ("TI", "Teknik Informatika"),
    ("TS", "Teknik Sipil"),
    ("TL", "Teknik Lingkungan dan Rekayasa Infrastruktur"),
    ("TA", "Teknik Arsitektur"),
    ("TE", "Teknik Elektro"),
    ("TM", "Teknik Mesin"),
    ("TK", "Teknik Kelautan"),
    ("PRODI-TEST", "Program Studi Contoh"),
)

CATEGORIES: tuple[tuple[str, str, bool, bool], ...] = (
    ("kekerasan", "Kekerasan", True, False),
    ("perundungan", "Perundungan", True, False),
    ("diskriminasi", "Diskriminasi", True, False),
    ("akademik", "Akademik", False, True),
    ("fasilitas", "Fasilitas", False, True),
    ("administrasi", "Administrasi", False, True),
    ("layanan", "Layanan", False, True),
    ("lainnya", "Lainnya", False, True),
)


def seed_reference_data(session: Session) -> None:
    for role_code, role_name in ROLES:
        if session.scalar(select(Role).where(Role.code == role_code)) is None:
            session.add(Role(code=role_code, name=role_name))

    for prodi_code, prodi_name in STUDY_PROGRAMS:
        if session.scalar(select(StudyProgram).where(StudyProgram.code == prodi_code)) is None:
            session.add(StudyProgram(code=prodi_code, name=prodi_name))

    for code, name, is_sensitive, allow_mediation in CATEGORIES:
        if session.scalar(select(ReportCategory).where(ReportCategory.code == code)) is None:
            session.add(
                ReportCategory(
                    code=code,
                    name=name,
                    is_sensitive=is_sensitive,
                    allow_anonymous=True,
                    allow_mediation=allow_mediation,
                )
            )
    session.flush()


def seed_development_accounts(session: Session, password: str) -> None:
    if settings.app_env.lower() != "development":
        raise RuntimeError("Akun uji hanya dapat dibuat dengan APP_ENV=development.")
    if not password:
        raise ValueError("DEV_SEED_PASSWORD wajib diisi untuk seed akun development.")
    password_hasher = PasswordHasher()
    study_program = session.scalar(select(StudyProgram).where(StudyProgram.code == "PRODI-TEST"))
    if study_program is None:
        raise RuntimeError("Seed PRODI-TEST harus dijalankan sebelum akun development.")

    for role_code, role_name in ROLES:
        role = session.scalar(select(Role).where(Role.code == role_code))
        if role is None:
            raise RuntimeError(f"Seed role {role_code.value} belum tersedia.")

        nim_nip = f"DEV-{role_code.value.upper()}"
        user = session.scalar(select(User).where(User.nim_nip == nim_nip))
        if user is None:
            user = User(
                nim_nip=nim_nip,
                name=f"Akun Uji {role_name}",
                email=f"dev-{role_code.value}@simpul.uho.ac.id",
                password_hash=password_hasher.hash(password),
                prodi_id=study_program.id,
                is_active=True,
            )
            session.add(user)
            session.flush()

        assignment = session.scalar(
            select(UserRole).where(
                UserRole.user_id == user.id,
                UserRole.role_id == role.id,
            )
        )
        if assignment is None:
            session.add(UserRole(user_id=user.id, role_id=role.id))
    session.flush()


def run_seed() -> None:
    with SessionLocal.begin() as session:
        seed_reference_data(session)
        if settings.app_env.lower() == "development":
            if settings.dev_seed_password is None:
                raise ValueError("DEV_SEED_PASSWORD wajib diatur untuk seed akun development.")
            seed_development_accounts(
                session,
                settings.dev_seed_password.get_secret_value(),
            )


if __name__ == "__main__":
    run_seed()
