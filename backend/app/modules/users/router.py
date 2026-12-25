from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.authorization import require_roles
from app.db.session import get_db
from app.modules.auth.enums import RoleCode
from app.modules.users.schema import (
    CSVImportRequest,
    CSVImportResponse,
    UserAdminRead,
    UserCreate,
    UserUpdate,
)
from app.modules.users.service import UserService

router = APIRouter(tags=["Pengguna"])
_SUPER_ADMIN = Depends(require_roles(RoleCode.SUPER_ADMIN.value))


@router.get(
    "",
    response_model=list[UserAdminRead],
    dependencies=[_SUPER_ADMIN],
    summary="Daftar akun",
)
def list_users(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    session: Session = Depends(get_db),
) -> list[UserAdminRead]:
    return UserService(session).list_users(offset=offset, limit=limit)


@router.post(
    "",
    response_model=UserAdminRead,
    status_code=status.HTTP_201_CREATED,
    dependencies=[_SUPER_ADMIN],
    summary="Buat akun",
)
def create_user(payload: UserCreate, session: Session = Depends(get_db)) -> UserAdminRead:
    return UserService(session).create_user(payload)


@router.post(
    "/import",
    response_model=CSVImportResponse,
    dependencies=[_SUPER_ADMIN],
    summary="Impor mahasiswa dari CSV",
)
def import_students(
    payload: CSVImportRequest,
    session: Session = Depends(get_db),
) -> CSVImportResponse:
    return UserService(session).import_students(payload.csv_content)


@router.get(
    "/{user_id}",
    response_model=UserAdminRead,
    dependencies=[_SUPER_ADMIN],
    summary="Detail akun",
)
def get_user(user_id: UUID, session: Session = Depends(get_db)) -> UserAdminRead:
    user = UserService(session).users.get(user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Akun tidak ditemukan.")
    return UserService._read(user)


@router.patch(
    "/{user_id}",
    response_model=UserAdminRead,
    dependencies=[_SUPER_ADMIN],
    summary="Perbarui atau nonaktifkan akun",
)
def update_user(
    user_id: UUID,
    payload: UserUpdate,
    session: Session = Depends(get_db),
) -> UserAdminRead:
    return UserService(session).update_user(user_id, payload)
