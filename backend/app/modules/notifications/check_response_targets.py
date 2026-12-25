"""Separate scheduled command: check breached initial response targets.

Run via cron, NOT inside API process:
    python -m app.modules.notifications.check_response_targets
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.logging import configure_logging
from app.db.session import SessionLocal
from app.modules.auth.enums import RoleCode
from app.modules.notifications.service import NotificationService
from app.modules.simpul.enums import ReportStatus
from app.modules.simpul.models import Report
from app.modules.simpul.repository import SimpulRepository

_OPEN_STATUSES = (
    ReportStatus.DIAJUKAN,
    ReportStatus.DIVERIFIKASI,
    ReportStatus.DITUGASKAN,
)


def check_response_targets(session: Session) -> int:
    now = datetime.now(UTC)
    overdue = list(
        session.scalars(
            select(Report)
            .where(
                Report.response_due_at.is_not(None),
                Report.response_due_at < now,
                Report.first_response_at.is_(None),
                Report.response_breach_notified_at.is_(None),
                Report.status.in_(_OPEN_STATUSES),
            )
            .order_by(Report.response_due_at.asc())
        )
    )
    notifier = NotificationService(session)
    count = 0
    for report in overdue:
        roles = notifier.users_with_role(RoleCode.SUPER_ADMIN.value)
        if report.category.is_sensitive:
            roles |= notifier.users_with_role(RoleCode.SATGAS_PPKPT.value)
        else:
            roles |= notifier.users_with_role(RoleCode.ADMIN_SIMPUL.value)
        roles |= set(SimpulRepository(session).list_active_officer_ids(report.id))
        if report.reported_user_id is not None:
            roles.discard(report.reported_user_id)
        if roles:
            notifier.notify(roles, "response_target_breach")
        report.response_breach_notified_at = now
        count += 1
    if overdue:
        session.commit()
    return count


def main() -> None:
    configure_logging()
    with SessionLocal() as session:
        checked = check_response_targets(session)
    print(f"response_targets_checked={checked}")


if __name__ == "__main__":
    main()
