from __future__ import annotations

from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import func, select, update
from sqlalchemy.dialects.mysql import insert as mysql_insert
from sqlalchemy.orm import Session, selectinload

from app.modules.auth.models import AuthLoginThrottle, AuthRefreshToken, User, UserRole


class UserRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def get_by_identifier(self, identifier: str) -> User | None:
        statement = select(User).where(
            (User.nim_nip == identifier) | (func.lower(User.email) == identifier.lower())
        )
        return self.session.scalar(statement)

    def get_by_id(self, user_id: UUID) -> User | None:
        return self.session.get(User, user_id)

    def list(self, *, offset: int, limit: int) -> list[User]:
        statement = select(User).order_by(User.created_at, User.id).offset(offset).limit(limit)
        return list(self.session.scalars(statement))

    def add(self, user: User) -> None:
        self.session.add(user)

    def get_refresh_token(self, token_hash: str, *, lock: bool = False) -> AuthRefreshToken | None:
        statement = select(AuthRefreshToken).where(AuthRefreshToken.token_hash == token_hash)
        if lock:
            statement = statement.with_for_update()
        return self.session.scalar(statement)

    def add_refresh_token(self, token: AuthRefreshToken) -> None:
        self.session.add(token)

    def revoke_refresh_family(self, family_id: UUID, now: datetime) -> None:
        self.session.execute(
            update(AuthRefreshToken)
            .where(
                AuthRefreshToken.family_id == family_id,
                AuthRefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )

    def ensure_throttle(
        self,
        *,
        scope: str,
        subject_hash: str,
        now: datetime,
    ) -> AuthLoginThrottle:
        self.session.execute(
            mysql_insert(AuthLoginThrottle)
            .prefix_with("IGNORE")
            .values(
                id=uuid4(),
                scope=scope,
                subject_hash=subject_hash,
                request_count=0,
                failed_count=0,
                window_started_at=now,
                locked_until=None,
                created_at=now,
                updated_at=now,
            )
        )
        statement = (
            select(AuthLoginThrottle)
            .where(
                AuthLoginThrottle.scope == scope,
                AuthLoginThrottle.subject_hash == subject_hash,
            )
            .with_for_update()
        )
        throttle = self.session.scalar(statement)
        if throttle is None:
            raise RuntimeError("Login throttle row was not persisted.")
        return throttle

    def get_roles(self, user_id: UUID) -> list[str]:
        statement = (
            select(UserRole).options(selectinload(UserRole.role)).where(UserRole.user_id == user_id)
        )
        assignments = self.session.scalars(statement).all()
        return [assignment.role.code.value for assignment in assignments]
