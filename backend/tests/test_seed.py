from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.seed import CATEGORIES, ROLES, seed_development_accounts, seed_reference_data
from app.modules.auth.models import Role, StudyProgram, User, UserRole
from app.modules.simpul.models import ReportCategory


def test_reference_and_development_seed_are_idempotent(db_session: Session, monkeypatch) -> None:
    monkeypatch.setattr(settings, "app_env", "development")
    seed_reference_data(db_session)
    seed_development_accounts(db_session, "test-only-development-password")
    db_session.flush()
    initial_role_count = db_session.scalar(select(func.count()).select_from(Role))
    initial_category_count = db_session.scalar(select(func.count()).select_from(ReportCategory))
    initial_user_count = db_session.scalar(select(func.count()).select_from(User))
    initial_assignment_count = db_session.scalar(select(func.count()).select_from(UserRole))

    seed_reference_data(db_session)
    seed_development_accounts(db_session, "test-only-development-password")
    db_session.flush()

    assert len(ROLES) == 7
    assert len(CATEGORIES) == 8
    assert db_session.scalar(select(func.count()).select_from(Role)) == initial_role_count
    assert (
        db_session.scalar(select(func.count()).select_from(ReportCategory))
        == initial_category_count
    )
    assert db_session.scalar(select(func.count()).select_from(User)) == initial_user_count
    assert db_session.scalar(select(func.count()).select_from(UserRole)) == initial_assignment_count
    assert (
        db_session.scalar(select(StudyProgram.id).where(StudyProgram.code == "PRODI-TEST"))
        is not None
    )
    for code in ("TI", "TS", "TL", "TA", "TE", "TM", "TK"):
        assert (
            db_session.scalar(select(StudyProgram.id).where(StudyProgram.code == code)) is not None
        )
    test_user = db_session.scalar(select(User).where(User.nim_nip == "DEV-MAHASISWA"))
    assert test_user is not None
    assert test_user.email.endswith("@simpul.uho.ac.id")
    assert test_user.password_hash.startswith("$argon2")
    assert test_user.password_hash != "test-only-development-password"


def test_sensitive_category_seed_forbids_mediation(db_session: Session) -> None:
    seed_reference_data(db_session)

    sensitive_categories = db_session.scalars(
        select(ReportCategory).where(ReportCategory.is_sensitive.is_(True))
    ).all()

    assert {category.code for category in sensitive_categories} == {
        "kekerasan",
        "perundungan",
        "diskriminasi",
    }
    assert all(not category.allow_mediation for category in sensitive_categories)
    assert all(category.allow_anonymous for category in sensitive_categories)


def test_seed_accounts_require_nonempty_development_password(
    db_session: Session, monkeypatch
) -> None:
    monkeypatch.setattr(settings, "app_env", "development")
    seed_reference_data(db_session)

    try:
        seed_development_accounts(db_session, "")
    except ValueError as error:
        assert "DEV_SEED_PASSWORD" in str(error)
    else:
        raise AssertionError("Empty development password must be rejected.")
