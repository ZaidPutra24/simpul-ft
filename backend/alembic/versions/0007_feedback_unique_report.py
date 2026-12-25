"""Add unique feedback per report.

Revision ID: 0007_feedback_unique_report
Revises: 0006_mediation_nullable_fields
Create Date: 2026-12-24
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0007_feedback_unique_report"
down_revision: str | None = "0006_mediation_nullable_fields"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_unique_constraint("uq_feedbacks_report_id", "feedbacks", ["report_id"])


def downgrade() -> None:
    op.drop_constraint("uq_feedbacks_report_id", "feedbacks", type_="unique")
