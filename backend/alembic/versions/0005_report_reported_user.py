"""Add reported_user_id to reports.

Revision ID: 0005_report_reported_user
Revises: 0004_report_cancelled_status
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0005_report_reported_user"
down_revision: str | None = "0004_report_cancelled_status"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("reports", sa.Column("reported_user_id", sa.CHAR(length=36), nullable=True))
    op.create_index("ix_reports_reported_user_id", "reports", ["reported_user_id"])
    op.create_foreign_key(
        "fk_reports_reported_user_id_users",
        "reports",
        "users",
        ["reported_user_id"],
        ["id"],
    )


def downgrade() -> None:
    op.drop_constraint("fk_reports_reported_user_id_users", "reports", type_="foreignkey")
    op.drop_index("ix_reports_reported_user_id", table_name="reports")
    op.drop_column("reports", "reported_user_id")
