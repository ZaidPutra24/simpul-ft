from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.authorization import get_current_user
from app.db.session import get_db
from app.modules.auth.models import User
from app.modules.notifications.schema import NotificationRead
from app.modules.notifications.service import NotificationService

router = APIRouter()


@router.get(
    "",
    response_model=list[NotificationRead],
    summary="Notifikasi dalam aplikasi",
    tags=["Notifikasi"],
)
def list_notifications(
    unread_only: bool = False,
    offset: int = 0,
    limit: int = 50,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_db),
) -> list[NotificationRead]:
    if limit < 1 or limit > 200 or offset < 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Parameter paginasi tidak valid.",
        )
    return [
        NotificationRead.model_validate(n)
        for n in NotificationService(session).list_for_user(
            user=user, unread_only=unread_only, offset=offset, limit=limit
        )
    ]


@router.get(
    "/unread-count",
    summary="Jumlah notifikasi belum dibaca",
    tags=["Notifikasi"],
)
def unread_count(
    user: User = Depends(get_current_user),
    session: Session = Depends(get_db),
) -> dict[str, int]:
    return {"unread_count": NotificationService(session).unread_count(user=user)}


@router.patch(
    "/{notification_id}/read",
    response_model=NotificationRead,
    summary="Tandai notifikasi dibaca",
    tags=["Notifikasi"],
)
def mark_notification_read(
    notification_id: UUID,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_db),
) -> NotificationRead:
    item = NotificationService(session).mark_read(notification_id, user=user)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Notifikasi tidak ditemukan."
        )
    return NotificationRead.model_validate(item)
