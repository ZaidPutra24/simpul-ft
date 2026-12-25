from __future__ import annotations

from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import current_user_roles
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import User
from app.modules.simpul.enums import AspirationStatus
from app.modules.simpul.models import Aspiration
from app.modules.simpul.schema import (
    AspirationCreateRequest,
    AspirationRead,
    AspirationResponseRequest,
)


class AspirationService:
    def __init__(self, session: Session) -> None:
        self.session = session

    def create(self, *, user: User, payload: AspirationCreateRequest) -> AspirationRead:
        aspiration = Aspiration(
            user_id=user.id,
            topic=payload.topic.strip(),
            content=payload.content.strip(),
            status=AspirationStatus.DIAJUKAN,
            response=None,
        )
        self.session.add(aspiration)
        self.session.commit()
        self.session.refresh(aspiration)
        return AspirationRead.model_validate(aspiration)

    def list_mine(self, *, user: User) -> list[AspirationRead]:
        stmt = (
            select(Aspiration)
            .where(Aspiration.user_id == user.id)
            .order_by(Aspiration.created_at.desc(), Aspiration.id.desc())
        )
        return [AspirationRead.model_validate(a) for a in self.session.scalars(stmt)]

    def _staff_roles(self, user: User) -> set[str]:
        return set(current_user_roles(user, self.session))

    def list_staff(self, *, user: User, status_filter: str | None) -> list[AspirationRead]:
        roles = self._staff_roles(user)
        if not roles.intersection(
            {RoleCode.ADMIN_SIMPUL.value, RoleCode.SUPER_ADMIN.value, RoleCode.AUDITOR.value}
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        stmt = select(Aspiration).order_by(Aspiration.created_at.desc(), Aspiration.id.desc())
        if status_filter:
            stmt = stmt.where(Aspiration.status == status_filter)
        return [AspirationRead.model_validate(a) for a in self.session.scalars(stmt)]

    def respond(
        self, aspiration_id: UUID, *, user: User, payload: AspirationResponseRequest
    ) -> AspirationRead:
        roles = self._staff_roles(user)
        if not roles.intersection({RoleCode.ADMIN_SIMPUL.value, RoleCode.SUPER_ADMIN.value}):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        aspiration = self.session.get(Aspiration, aspiration_id)
        if aspiration is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Aspirasi tidak ditemukan."
            )
        if payload.status == AspirationStatus.DITANGGAPI and not payload.response.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Tanggapan wajib diisi.",
            )
        aspiration.status = payload.status
        if payload.response.strip():
            aspiration.response = payload.response.strip()
        elif payload.status == AspirationStatus.DITANGGAPI:
            aspiration.response = payload.response.strip()
        self.session.commit()
        self.session.refresh(aspiration)
        return AspirationRead.model_validate(aspiration)
