"""Add dibatalkan report status.

Revision ID: 0004_report_cancelled_status
Revises: 0003_auth_security
Create Date: 2026-12-23
"""

from collections.abc import Sequence

from sqlalchemy import text

from alembic import op

revision: str = "0004_report_cancelled_status"
down_revision: str | None = "0003_auth_security"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_REPORT_STATUSES = (
    "'diajukan', 'diverifikasi', 'ditolak', 'ditugaskan', "
    "'dalam_penanganan', 'menunggu_pelapor', 'selesai', 'ditutup', 'dibatalkan'"
)


def _is_mariadb() -> bool:
    conn = op.get_bind()
    version = str(conn.execute(text("SELECT VERSION()")).scalar() or "")
    return "mariadb" in version.lower()


def _replace_check(table: str, old_name: str, new_name: str, expr: str) -> None:
    if _is_mariadb():
        op.execute(f"ALTER TABLE {table} DROP CONSTRAINT IF EXISTS {old_name}")
    else:
        op.execute(f"ALTER TABLE {table} DROP CHECK {old_name}")
    op.execute(f"ALTER TABLE {table} ADD CONSTRAINT {new_name} CHECK ({expr})")


def upgrade() -> None:
    _replace_check(
        "reports",
        "ck_reports_status",
        "ck_reports_status",
        f"status IN ({_REPORT_STATUSES})",
    )
    _replace_check(
        "report_status_history",
        "ck_report_status_history_from_status",
        "ck_report_status_history_from_status",
        f"from_status IS NULL OR from_status IN ({_REPORT_STATUSES})",
    )
    _replace_check(
        "report_status_history",
        "ck_report_status_history_to_status",
        "ck_report_status_history_to_status",
        f"to_status IN ({_REPORT_STATUSES})",
    )


def downgrade() -> None:
    old = (
        "'diajukan', 'diverifikasi', 'ditolak', 'ditugaskan', "
        "'dalam_penanganan', 'menunggu_pelapor', 'selesai', 'ditutup'"
    )
    _replace_check(
        "report_status_history",
        "ck_report_status_history_to_status",
        "ck_report_status_history_to_status",
        f"to_status IN ({old})",
    )
    _replace_check(
        "report_status_history",
        "ck_report_status_history_from_status",
        "ck_report_status_history_from_status",
        f"from_status IS NULL OR from_status IN ({old})",
    )
    _replace_check("reports", "ck_reports_status", "ck_reports_status", f"status IN ({old})")
