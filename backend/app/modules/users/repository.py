from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.modules.auth.models import Role, StudyProgram, User, UserRole


class UserRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def get(self, user_id) -> User | None:
        statement = (
            select(User)
            .options(
                selectinload(User.roles).selectinload(UserRole.role),
                selectinload(User.study_program),
            )
            .where(User.id == user_id)
        )
        return self.session.scalar(statement)

    def list(self, *, offset: int, limit: int) -> list[User]:
        statement = (
            select(User)
            .options(
                selectinload(User.roles).selectinload(UserRole.role),
                selectinload(User.study_program),
            )
            .order_by(User.created_at, User.id)
            .offset(offset)
            .limit(limit)
        )
        return list(self.session.scalars(statement))

    def get_by_nim_nip(self, nim_nip: str) -> User | None:
        return self.session.scalar(select(User).where(User.nim_nip == nim_nip))

    def get_by_email(self, email: str) -> User | None:
        return self.session.scalar(
            select(User).where(func.lower(User.email) == email.strip().lower())
        )

    def get_roles(self, role_codes: set[str]) -> list[Role]:
        return list(self.session.scalars(select(Role).where(Role.code.in_(role_codes))))

    def get_study_program(self, code: str | None) -> StudyProgram | None:
        if code is None:
            return None
        return self.session.scalar(select(StudyProgram).where(StudyProgram.code == code))

    def add(self, user: User) -> None:
        self.session.add(user)
