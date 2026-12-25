from datetime import UTC, date, datetime
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, UTCDateTime, UUIDTimestampMixin
from app.db.types import EncryptedText, EnumString
from app.modules.simpul.enums import (
    AspirationStatus,
    IdentityMode,
    MediationAgreementStatus,
    MediationStatus,
    ReportStatus,
)

_IDENTITY_MODES = ", ".join(f"'{value.value}'" for value in IdentityMode)
_REPORT_STATUSES = ", ".join(f"'{value.value}'" for value in ReportStatus)
_MEDIATION_STATUSES = ", ".join(f"'{value.value}'" for value in MediationStatus)
_AGREEMENT_STATUSES = ", ".join(f"'{value.value}'" for value in MediationAgreementStatus)
_ASPIRATION_STATUSES = ", ".join(f"'{value.value}'" for value in AspirationStatus)


def _mysql_table_options() -> dict[str, str]:
    return {
        "mysql_engine": "InnoDB",
        "mysql_charset": "utf8mb4",
        "mysql_collate": "utf8mb4_unicode_ci",
    }


class ReportCategory(UUIDTimestampMixin, Base):
    __tablename__ = "report_categories"
    __table_args__ = (
        CheckConstraint(
            "is_sensitive = 0 OR allow_mediation = 0",
            name="ck_report_categories_sensitive_no_mediation",
        ),
        _mysql_table_options(),
    )

    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    is_sensitive: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    allow_anonymous: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    allow_mediation: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Report(UUIDTimestampMixin, Base):
    __tablename__ = "reports"
    __table_args__ = (
        CheckConstraint(
            f"identity_mode IN ({_IDENTITY_MODES})",
            name="ck_reports_identity_mode",
        ),
        CheckConstraint(
            f"status IN ({_REPORT_STATUSES})",
            name="ck_reports_status",
        ),
        CheckConstraint(
            "identity_mode <> 'ANONIM' OR reporter_id IS NULL",
            name="ck_reports_anonymous_reporter_null",
        ),
        Index("ix_reports_category_id", "category_id"),
        Index("ix_reports_reporter_id", "reporter_id"),
        Index("ix_reports_reported_user_id", "reported_user_id"),
        Index("ix_reports_status_created_at", "status", "created_at"),
        Index("ix_reports_response_due_at", "response_due_at"),
        _mysql_table_options(),
    )

    ticket_no: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    category_id: Mapped[UUID] = mapped_column(
        ForeignKey("report_categories.id"),
        nullable=False,
    )
    identity_mode: Mapped[IdentityMode] = mapped_column(
        EnumString(IdentityMode, 20),
        nullable=False,
    )
    reporter_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id"),
        nullable=True,
    )
    reported_user_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id"),
        nullable=True,
    )
    access_pin_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(EncryptedText(), nullable=False)
    location: Mapped[str] = mapped_column(String(500), nullable=False)
    incident_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    related_party: Mapped[str] = mapped_column(EncryptedText(), nullable=False)
    contact_pref: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[ReportStatus] = mapped_column(
        EnumString(ReportStatus, 40),
        default=ReportStatus.DIAJUKAN,
        nullable=False,
    )
    urgency: Mapped[str] = mapped_column(String(30), nullable=False)
    first_response_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    response_due_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    response_breach_notified_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime(), nullable=True
    )
    closed_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)

    category: Mapped["ReportCategory"] = relationship()
    attachments: Mapped[list["ReportAttachment"]] = relationship(
        back_populates="report", cascade="all, delete-orphan"
    )


class ReportAttachment(UUIDTimestampMixin, Base):
    __tablename__ = "report_attachments"
    __table_args__ = (
        UniqueConstraint("report_id", "file_id", name="uq_report_attachments_report_file"),
        Index("ix_report_attachments_file_id", "file_id"),
        _mysql_table_options(),
    )

    report_id: Mapped[UUID] = mapped_column(
        ForeignKey("reports.id", ondelete="CASCADE"),
        nullable=False,
    )
    file_id: Mapped[UUID] = mapped_column(
        ForeignKey("files.id", ondelete="CASCADE"),
        nullable=False,
    )

    report: Mapped["Report"] = relationship(back_populates="attachments")


class ReportAssignment(UUIDTimestampMixin, Base):
    __tablename__ = "report_assignments"
    __table_args__ = (
        Index("ix_report_assignments_officer_id", "officer_id"),
        _mysql_table_options(),
    )

    report_id: Mapped[UUID] = mapped_column(
        ForeignKey("reports.id", ondelete="CASCADE"),
        nullable=False,
    )
    officer_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), nullable=False)
    assigned_by: Mapped[UUID] = mapped_column(ForeignKey("users.id"), nullable=False)
    assigned_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )
    ended_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)


class ReportStatusHistory(UUIDTimestampMixin, Base):
    __tablename__ = "report_status_history"
    __table_args__ = (
        CheckConstraint(
            f"from_status IS NULL OR from_status IN ({_REPORT_STATUSES})",
            name="ck_report_status_history_from_status",
        ),
        CheckConstraint(
            f"to_status IN ({_REPORT_STATUSES})",
            name="ck_report_status_history_to_status",
        ),
        Index("ix_report_status_history_report_created", "report_id", "created_at"),
        Index("ix_report_status_history_actor_id", "actor_id"),
        _mysql_table_options(),
    )

    report_id: Mapped[UUID] = mapped_column(
        ForeignKey("reports.id", ondelete="CASCADE"),
        nullable=False,
    )
    from_status: Mapped[ReportStatus | None] = mapped_column(
        EnumString(ReportStatus, 40),
        nullable=True,
    )
    to_status: Mapped[ReportStatus] = mapped_column(
        EnumString(ReportStatus, 40),
        nullable=False,
    )
    actor_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    note: Mapped[str] = mapped_column(Text, nullable=False)


class ReportMessage(UUIDTimestampMixin, Base):
    __tablename__ = "report_messages"
    __table_args__ = (
        Index("ix_report_messages_report_created", "report_id", "created_at"),
        Index("ix_report_messages_sender_id", "sender_id"),
        _mysql_table_options(),
    )

    report_id: Mapped[UUID] = mapped_column(
        ForeignKey("reports.id", ondelete="CASCADE"),
        nullable=False,
    )
    sender_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    sender_type: Mapped[str] = mapped_column(String(30), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_internal: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class Mediation(UUIDTimestampMixin, Base):
    __tablename__ = "mediations"
    __table_args__ = (
        CheckConstraint(
            f"status IN ({_MEDIATION_STATUSES})",
            name="ck_mediations_status",
        ),
        Index("ix_mediations_mediator_id", "mediator_id"),
        _mysql_table_options(),
    )

    report_id: Mapped[UUID] = mapped_column(
        ForeignKey("reports.id", ondelete="CASCADE"),
        nullable=False,
    )
    mediator_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    scheduled_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    place: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    status: Mapped[MediationStatus] = mapped_column(
        EnumString(MediationStatus, 30),
        default=MediationStatus.DIAJUKAN,
        nullable=False,
    )
    result_note: Mapped[str] = mapped_column(Text, nullable=False, default="")


class MediationAgreement(UUIDTimestampMixin, Base):
    __tablename__ = "mediation_agreements"
    __table_args__ = (
        CheckConstraint(
            f"status IN ({_AGREEMENT_STATUSES})",
            name="ck_mediation_agreements_status",
        ),
        _mysql_table_options(),
    )

    mediation_id: Mapped[UUID] = mapped_column(
        ForeignKey("mediations.id", ondelete="CASCADE"),
        nullable=False,
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[MediationAgreementStatus] = mapped_column(
        EnumString(MediationAgreementStatus, 20),
        default=MediationAgreementStatus.AKTIF,
        nullable=False,
    )


class Aspiration(UUIDTimestampMixin, Base):
    __tablename__ = "aspirations"
    __table_args__ = (
        CheckConstraint(
            f"status IN ({_ASPIRATION_STATUSES})",
            name="ck_aspirations_status",
        ),
        Index("ix_aspirations_user_status", "user_id", "status"),
        _mysql_table_options(),
    )

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    topic: Mapped[str] = mapped_column(String(200), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[AspirationStatus] = mapped_column(
        EnumString(AspirationStatus, 20),
        default=AspirationStatus.DIAJUKAN,
        nullable=False,
    )
    response: Mapped[str | None] = mapped_column(Text, nullable=True)


class Feedback(UUIDTimestampMixin, Base):
    __tablename__ = "feedbacks"
    __table_args__ = (
        CheckConstraint("rating BETWEEN 1 AND 5", name="ck_feedbacks_rating_range"),
        UniqueConstraint("report_id", name="uq_feedbacks_report_id"),
        Index("ix_feedbacks_report_id", "report_id"),
        Index("ix_feedbacks_user_id", "user_id"),
        _mysql_table_options(),
    )

    service: Mapped[str] = mapped_column(String(100), nullable=False)
    report_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("reports.id", ondelete="SET NULL"),
        nullable=True,
    )
    user_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
