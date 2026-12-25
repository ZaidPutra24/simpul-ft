from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, UTCDateTime, UUIDChar36, UUIDTimestampMixin
from app.db.types import EnumString
from app.modules.auth.enums import RoleCode


class StudyProgram(UUIDTimestampMixin, Base):
    __tablename__ = "study_programs"
    __table_args__ = {
        "mysql_engine": "InnoDB",
        "mysql_charset": "utf8mb4",
        "mysql_collate": "utf8mb4_unicode_ci",
    }

    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    users: Mapped[list["User"]] = relationship(back_populates="study_program")


class Role(UUIDTimestampMixin, Base):
    __tablename__ = "roles"
    __table_args__ = (
        CheckConstraint(
            "code IN "
            "('mahasiswa', 'admin_simpul', 'petugas_simpul', 'satgas_ppkpt', "
            "'pimpinan', 'auditor', 'super_admin')",
            name="ck_roles_code",
        ),
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
            "mysql_collate": "utf8mb4_unicode_ci",
        },
    )

    code: Mapped[RoleCode] = mapped_column(EnumString(RoleCode, 50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    users: Mapped[list["UserRole"]] = relationship(back_populates="role")


class User(UUIDTimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = {
        "mysql_engine": "InnoDB",
        "mysql_charset": "utf8mb4",
        "mysql_collate": "utf8mb4_unicode_ci",
    }

    nim_nip: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    prodi_id: Mapped[UUID | None] = mapped_column(ForeignKey("study_programs.id"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    study_program: Mapped[StudyProgram | None] = relationship(back_populates="users")
    roles: Mapped[list["UserRole"]] = relationship(back_populates="user")


class UserRole(UUIDTimestampMixin, Base):
    __tablename__ = "user_roles"
    __table_args__ = (
        UniqueConstraint("user_id", "role_id"),
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
            "mysql_collate": "utf8mb4_unicode_ci",
        },
    )

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    role_id: Mapped[UUID] = mapped_column(
        ForeignKey("roles.id", ondelete="CASCADE"), nullable=False
    )
    user: Mapped[User] = relationship(back_populates="roles")
    role: Mapped[Role] = relationship(back_populates="users")


class AuthRefreshToken(UUIDTimestampMixin, Base):
    __tablename__ = "auth_refresh_tokens"
    __table_args__ = (
        Index("ix_auth_refresh_tokens_family_id", "family_id"),
        Index("ix_auth_refresh_tokens_user_id", "user_id"),
        Index("ix_auth_refresh_tokens_expires_at", "expires_at"),
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
            "mysql_collate": "utf8mb4_unicode_ci",
        },
    )

    family_id: Mapped[UUID] = mapped_column(UUIDChar36(), nullable=False)
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)


class AuthLoginThrottle(UUIDTimestampMixin, Base):
    __tablename__ = "auth_login_throttles"
    __table_args__ = (
        CheckConstraint("scope IN ('identifier', 'ip')", name="ck_auth_login_throttles_scope"),
        CheckConstraint("request_count >= 0", name="ck_auth_login_throttles_requests"),
        CheckConstraint("failed_count >= 0", name="ck_auth_login_throttles_failures"),
        UniqueConstraint("scope", "subject_hash", name="uq_auth_login_throttles_subject"),
        Index("ix_auth_login_throttles_locked_until", "locked_until"),
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
            "mysql_collate": "utf8mb4_unicode_ci",
        },
    )

    scope: Mapped[str] = mapped_column(String(20), nullable=False)
    subject_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    failed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    window_started_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    locked_until: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
