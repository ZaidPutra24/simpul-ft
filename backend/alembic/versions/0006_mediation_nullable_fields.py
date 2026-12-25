"""Make mediation mediator/schedule nullable for request stage.

Revision ID: 0006_mediation_nullable_fields
Revises: 0005_report_reported_user
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0006_mediation_nullable_fields"
down_revision: str | None = "0005_report_reported_user"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column("mediations", "mediator_id", existing_type=sa.CHAR(length=36), nullable=True)
    op.alter_column(
        "mediations", "scheduled_at", existing_type=sa.DateTime(timezone=True), nullable=True
    )


def downgrade() -> None:
    op.alter_column(
        "mediations", "scheduled_at", existing_type=sa.DateTime(timezone=True), nullable=False
    )
    op.alter_column("mediations", "mediator_id", existing_type=sa.CHAR(length=36), nullable=False)
