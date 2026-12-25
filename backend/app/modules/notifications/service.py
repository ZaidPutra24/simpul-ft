from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.auth.models import Role, User, UserRole
from app.modules.notifications.models import Notification

# Fixed templates: no ticket numbers, descriptions, names, or case details.
_TEMPLATES: dict[str, tuple[str, str]] = {
    "status_changed": (
        "Pembaruan status laporan",
        "Status sebuah laporan telah diperbarui. Buka aplikasi untuk melihat detailnya.",
    ),
    "new_message": (
        "Pesan baru",
        "Ada pesan baru terkait laporan. Buka aplikasi untuk membacanya.",
    ),
    "assignment": (
        "Penugasan laporan",
        "Anda ditugaskan menangani sebuah laporan. Buka aplikasi untuk melihat detailnya.",
    ),
    "mediation_scheduled": (
        "Jadwal mediasi ditetapkan",
        "Jadwal mediasi untuk sebuah laporan telah ditetapkan. "
        "Buka aplikasi untuk melihat detailnya.",
    ),
    "response_target_breach": (
        "Target respons terlampaui",
        "Target respons awal untuk sebuah laporan telah terlampaui. "
        "Segera tindak lanjuti di aplikasi.",
    ),
}


class NotificationService:
    def __init__(self, session: Session) -> None:
        self.session = session

    def notify(
        self,
        user_ids: set[UUID] | list[UUID],
        notification_type: str,
        *,
        exclude: UUID | None = None,
    ) -> int:
        if notification_type not in _TEMPLATES:
            raise ValueError(f"Unknown notification type: {notification_type}")
        title, body = _TEMPLATES[notification_type]
        created = 0
        for user_id in set(user_ids):
            if exclude is not None and user_id == exclude:
                continue
            self.session.add(
                Notification(user_id=user_id, type=notification_type, title=title, body=body)
            )
            created += 1
        return created

    def users_with_role(self, role_code: str) -> set[UUID]:
        stmt = (
            select(User.id)
            .join(UserRole, UserRole.user_id == User.id)
            .join(Role, Role.id == UserRole.role_id)
            .where(Role.code == role_code, User.is_active.is_(True))
        )
        return set(self.session.scalars(stmt))

    def list_for_user(
        self, *, user: User, unread_only: bool, offset: int, limit: int
    ) -> list[Notification]:
        stmt = (
            select(Notification)
            .where(Notification.user_id == user.id)
            .order_by(Notification.created_at.desc(), Notification.id.desc())
            .offset(offset)
            .limit(limit)
        )
        if unread_only:
            stmt = stmt.where(Notification.is_read.is_(False))
        return list(self.session.scalars(stmt))

    def unread_count(self, *, user: User) -> int:
        return int(
            self.session.scalar(
                select(func.count(Notification.id)).where(
                    Notification.user_id == user.id, Notification.is_read.is_(False)
                )
            )
            or 0
        )

    def mark_read(self, notification_id: UUID, *, user: User) -> Notification | None:
        item = self.session.scalar(
            select(Notification).where(
                Notification.id == notification_id, Notification.user_id == user.id
            )
        )
        if item is None:
            return None
        if not item.is_read:
            item.is_read = True
            item.read_at = datetime.now(UTC)
            self.session.commit()
            self.session.refresh(item)
        return item
