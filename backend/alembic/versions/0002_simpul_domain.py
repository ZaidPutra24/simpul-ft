"""Add SIMPUL domain and shared support tables.

Revision ID: 0002_simpul_domain
Revises: 0001_simpul_foundation
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import mysql

from alembic import op

revision: str = "0002_simpul_domain"
down_revision: str | None = "0001_simpul_foundation"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_MYSQL_OPTIONS = {
    "mysql_engine": "InnoDB",
    "mysql_charset": "utf8mb4",
    "mysql_collate": "utf8mb4_unicode_ci",
}
_ROLE_CODES = (
    "'mahasiswa', 'admin_simpul', 'petugas_simpul', 'satgas_ppkpt', "
    "'pimpinan', 'auditor', 'super_admin'"
)
_IDENTITY_MODES = "'TERBUKA', 'RAHASIA', 'ANONIM'"
_REPORT_STATUSES = (
    "'diajukan', 'diverifikasi', 'ditolak', 'ditugaskan', "
    "'dalam_penanganan', 'menunggu_pelapor', 'selesai', 'ditutup'"
)
_MEDIATION_STATUSES = "'diajukan', 'dijadwalkan', 'berlangsung', 'selesai', 'dibatalkan', 'ditolak'"
_AGREEMENT_STATUSES = "'aktif', 'terpenuhi', 'terlambat', 'dibatalkan'"
_ASPIRATION_STATUSES = "'diajukan', 'ditinjau', 'ditanggapi', 'ditutup'"


def upgrade() -> None:
    op.create_check_constraint("ck_roles_code", "roles", f"code IN ({_ROLE_CODES})")

    op.create_table(
        "files",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("storage_key", sa.String(512), nullable=False),
        sa.Column("original_name", sa.String(255), nullable=False),
        sa.Column("mime_type", sa.String(255), nullable=False),
        sa.Column("size", sa.BigInteger(), nullable=False),
        sa.Column("uploaded_by", sa.CHAR(36), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint("size >= 0", name="ck_files_size_nonnegative"),
        sa.ForeignKeyConstraint(["uploaded_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("storage_key"),
        **_MYSQL_OPTIONS,
    )
    op.create_index("ix_files_uploaded_by", "files", ["uploaded_by"])

    op.create_table(
        "report_categories",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("code", sa.String(50), nullable=False),
        sa.Column("name", sa.String(150), nullable=False),
        sa.Column("is_sensitive", sa.Boolean(), nullable=False),
        sa.Column("allow_anonymous", sa.Boolean(), nullable=False),
        sa.Column("allow_mediation", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint(
            "is_sensitive = 0 OR allow_mediation = 0",
            name="ck_report_categories_sensitive_no_mediation",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
        **_MYSQL_OPTIONS,
    )

    op.create_table(
        "reports",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("ticket_no", sa.String(50), nullable=False),
        sa.Column("category_id", sa.CHAR(36), nullable=False),
        sa.Column("identity_mode", sa.String(20), nullable=False),
        sa.Column("reporter_id", sa.CHAR(36), nullable=True),
        sa.Column("access_pin_hash", sa.String(255), nullable=False),
        sa.Column("description", mysql.LONGBLOB(), nullable=False),
        sa.Column("location", sa.String(500), nullable=False),
        sa.Column("incident_at", sa.DateTime(), nullable=False),
        sa.Column("related_party", mysql.LONGBLOB(), nullable=False),
        sa.Column("contact_pref", sa.String(100), nullable=False),
        sa.Column("status", sa.String(40), nullable=False),
        sa.Column("urgency", sa.String(30), nullable=False),
        sa.Column("first_response_at", sa.DateTime(), nullable=True),
        sa.Column("closed_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint(
            f"identity_mode IN ({_IDENTITY_MODES})",
            name="ck_reports_identity_mode",
        ),
        sa.CheckConstraint(
            f"status IN ({_REPORT_STATUSES})",
            name="ck_reports_status",
        ),
        sa.CheckConstraint(
            "identity_mode <> 'ANONIM' OR reporter_id IS NULL",
            name="ck_reports_anonymous_reporter_null",
        ),
        sa.ForeignKeyConstraint(["category_id"], ["report_categories.id"]),
        sa.ForeignKeyConstraint(["reporter_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("ticket_no"),
        **_MYSQL_OPTIONS,
    )
    op.create_index("ix_reports_category_id", "reports", ["category_id"])
    op.create_index("ix_reports_reporter_id", "reports", ["reporter_id"])
    op.create_index("ix_reports_status_created_at", "reports", ["status", "created_at"])

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("actor_id", sa.CHAR(36), nullable=True),
        sa.Column("action", sa.String(100), nullable=False),
        sa.Column("entity", sa.String(100), nullable=False),
        sa.Column("entity_id", sa.CHAR(36), nullable=False),
        sa.Column("metadata", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        **_MYSQL_OPTIONS,
    )
    op.create_index("ix_audit_logs_actor_id", "audit_logs", ["actor_id"])
    op.create_index("ix_audit_logs_entity_id", "audit_logs", ["entity_id"])
    op.create_index(
        "ix_audit_logs_entity_entity_id",
        "audit_logs",
        ["entity", "entity_id"],
    )

    op.create_table(
        "report_attachments",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("report_id", sa.CHAR(36), nullable=False),
        sa.Column("file_id", sa.CHAR(36), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["file_id"], ["files.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["report_id"], ["reports.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "report_id",
            "file_id",
            name="uq_report_attachments_report_file",
        ),
        **_MYSQL_OPTIONS,
    )
    op.create_index("ix_report_attachments_file_id", "report_attachments", ["file_id"])

    op.create_table(
        "report_assignments",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("report_id", sa.CHAR(36), nullable=False),
        sa.Column("officer_id", sa.CHAR(36), nullable=False),
        sa.Column("assigned_by", sa.CHAR(36), nullable=False),
        sa.Column("assigned_at", sa.DateTime(), nullable=False),
        sa.Column("ended_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["assigned_by"], ["users.id"]),
        sa.ForeignKeyConstraint(["officer_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["report_id"], ["reports.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        **_MYSQL_OPTIONS,
    )
    op.create_index("ix_report_assignments_officer_id", "report_assignments", ["officer_id"])

    op.create_table(
        "report_status_history",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("report_id", sa.CHAR(36), nullable=False),
        sa.Column("from_status", sa.String(40), nullable=True),
        sa.Column("to_status", sa.String(40), nullable=False),
        sa.Column("actor_id", sa.CHAR(36), nullable=True),
        sa.Column("note", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint(
            f"from_status IS NULL OR from_status IN ({_REPORT_STATUSES})",
            name="ck_report_status_history_from_status",
        ),
        sa.CheckConstraint(
            f"to_status IN ({_REPORT_STATUSES})",
            name="ck_report_status_history_to_status",
        ),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["report_id"], ["reports.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        **_MYSQL_OPTIONS,
    )
    op.create_index(
        "ix_report_status_history_report_created",
        "report_status_history",
        ["report_id", "created_at"],
    )
    op.create_index("ix_report_status_history_actor_id", "report_status_history", ["actor_id"])

    op.create_table(
        "report_messages",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("report_id", sa.CHAR(36), nullable=False),
        sa.Column("sender_id", sa.CHAR(36), nullable=True),
        sa.Column("sender_type", sa.String(30), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("is_internal", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["report_id"], ["reports.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["sender_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        **_MYSQL_OPTIONS,
    )
    op.create_index(
        "ix_report_messages_report_created",
        "report_messages",
        ["report_id", "created_at"],
    )
    op.create_index("ix_report_messages_sender_id", "report_messages", ["sender_id"])

    op.create_table(
        "mediations",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("report_id", sa.CHAR(36), nullable=False),
        sa.Column("mediator_id", sa.CHAR(36), nullable=False),
        sa.Column("scheduled_at", sa.DateTime(), nullable=False),
        sa.Column("place", sa.String(500), nullable=False),
        sa.Column("status", sa.String(30), nullable=False),
        sa.Column("result_note", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint(
            f"status IN ({_MEDIATION_STATUSES})",
            name="ck_mediations_status",
        ),
        sa.ForeignKeyConstraint(["mediator_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["report_id"], ["reports.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        **_MYSQL_OPTIONS,
    )
    op.create_index("ix_mediations_mediator_id", "mediations", ["mediator_id"])

    op.create_table(
        "mediation_agreements",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("mediation_id", sa.CHAR(36), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("due_date", sa.Date(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint(
            f"status IN ({_AGREEMENT_STATUSES})",
            name="ck_mediation_agreements_status",
        ),
        sa.ForeignKeyConstraint(["mediation_id"], ["mediations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        **_MYSQL_OPTIONS,
    )

    op.create_table(
        "aspirations",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("user_id", sa.CHAR(36), nullable=False),
        sa.Column("topic", sa.String(200), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("response", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint(
            f"status IN ({_ASPIRATION_STATUSES})",
            name="ck_aspirations_status",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        **_MYSQL_OPTIONS,
    )
    op.create_index("ix_aspirations_user_status", "aspirations", ["user_id", "status"])

    op.create_table(
        "feedbacks",
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("service", sa.String(100), nullable=False),
        sa.Column("report_id", sa.CHAR(36), nullable=True),
        sa.Column("user_id", sa.CHAR(36), nullable=True),
        sa.Column("rating", sa.Integer(), nullable=False),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint("rating BETWEEN 1 AND 5", name="ck_feedbacks_rating_range"),
        sa.ForeignKeyConstraint(["report_id"], ["reports.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        **_MYSQL_OPTIONS,
    )
    op.create_index("ix_feedbacks_report_id", "feedbacks", ["report_id"])
    op.create_index("ix_feedbacks_user_id", "feedbacks", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_feedbacks_user_id", table_name="feedbacks")
    op.drop_index("ix_feedbacks_report_id", table_name="feedbacks")
    op.drop_table("feedbacks")
    op.drop_index("ix_aspirations_user_status", table_name="aspirations")
    op.drop_table("aspirations")
    op.drop_table("mediation_agreements")
    op.drop_index("ix_mediations_mediator_id", table_name="mediations")
    op.drop_table("mediations")
    op.drop_index("ix_report_messages_sender_id", table_name="report_messages")
    op.drop_index("ix_report_messages_report_created", table_name="report_messages")
    op.drop_table("report_messages")
    op.drop_index("ix_report_status_history_actor_id", table_name="report_status_history")
    op.drop_index("ix_report_status_history_report_created", table_name="report_status_history")
    op.drop_table("report_status_history")
    op.drop_index("ix_report_assignments_officer_id", table_name="report_assignments")
    op.drop_table("report_assignments")
    op.drop_index("ix_report_attachments_file_id", table_name="report_attachments")
    op.drop_table("report_attachments")
    op.drop_index("ix_audit_logs_entity_entity_id", table_name="audit_logs")
    op.drop_index("ix_audit_logs_entity_id", table_name="audit_logs")
    op.drop_index("ix_audit_logs_actor_id", table_name="audit_logs")
    op.drop_table("audit_logs")
    op.drop_index("ix_reports_status_created_at", table_name="reports")
    op.drop_index("ix_reports_reporter_id", table_name="reports")
    op.drop_index("ix_reports_category_id", table_name="reports")
    op.drop_table("reports")
    op.drop_table("report_categories")
    op.drop_index("ix_files_uploaded_by", table_name="files")
    op.drop_table("files")
    op.drop_constraint("ck_roles_code", "roles", type_="check")
