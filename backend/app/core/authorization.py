from collections.abc import Collection
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import User
from app.modules.auth.repository import UserRepository
from app.modules.auth.service import decode_access_token

_BEARER = HTTPBearer(auto_error=False)
_ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    RoleCode.SUPER_ADMIN.value: frozenset(
        {"users:read", "users:write", "users:import", "roles:assign", "audit:read"}
    ),
    RoleCode.ADMIN_SIMPUL.value: frozenset(
        {"reports:read", "reports:verify", "reports:assign", "aspirations:read", "mediations:read"}
    ),
    RoleCode.PETUGAS_SIMPUL.value: frozenset(
        {
            "reports:read_assigned",
            "reports:update_assigned",
            "reports:message_assigned",
            "mediations:manage_assigned",
        }
    ),
    RoleCode.SATGAS_PPKPT.value: frozenset(
        {
            "reports:read_sensitive_assigned",
            "reports:update_sensitive_assigned",
            "reports:assign_sensitive",
        }
    ),
    RoleCode.PIMPINAN.value: frozenset({"dashboard:read"}),
    RoleCode.AUDITOR.value: frozenset({"dashboard:read", "audit:read"}),
    RoleCode.MAHASISWA.value: frozenset(
        {"reports:create", "reports:read_own", "aspirations:create", "feedback:create"}
    ),
}


def require_any_role(user_roles: Collection[str], allowed_roles: Collection[str]) -> None:
    if not set(user_roles).intersection(allowed_roles):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akses ditolak.",
        )


def permissions_for_roles(user_roles: Collection[str]) -> list[str]:
    return sorted(
        {
            permission
            for role in user_roles
            for permission in _ROLE_PERMISSIONS.get(role, frozenset())
        }
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_BEARER),
    session: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autentikasi diperlukan.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        user_id: UUID = decode_access_token(credentials.credentials)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token akses tidak valid.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None

    user = UserRepository(session).get_by_id(user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autentikasi diperlukan.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def current_user_roles(user: User, session: Session) -> list[str]:
    return UserRepository(session).get_roles(user.id)


def require_roles(*allowed_roles: str):
    def dependency(
        user: User = Depends(get_current_user),
        session: Session = Depends(get_db),
    ) -> User:
        require_any_role(current_user_roles(user, session), allowed_roles)
        return user

    return dependency


def require_permissions(*allowed_permissions: str):
    def dependency(
        user: User = Depends(get_current_user),
        session: Session = Depends(get_db),
    ) -> User:
        roles = current_user_roles(user, session)
        actual_permissions = set(permissions_for_roles(roles))
        if not actual_permissions.intersection(allowed_permissions):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Akses ditolak.",
            )
        return user

    return dependency
