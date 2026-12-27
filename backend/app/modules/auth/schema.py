from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    nim_nip: str
    name: str
    email: EmailStr
    is_active: bool


class LoginRequest(BaseModel):
    identifier: str
    password: str

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {"identifier": "20240001", "password": "contoh-password"},
                {"identifier": "mahasiswa@example.ac.id", "password": "contoh-password"},
            ]
        }
    )


class RefreshRequest(BaseModel):
    refresh_token: str | None = None

    model_config = ConfigDict(
        json_schema_extra={"examples": [{"refresh_token": "opaque-refresh-token"}]}
    )


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    refresh_token: str | None = None
    csrf_token: str | None = None

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "access_token": "eyJ...access",
                    "token_type": "bearer",
                    "expires_in": 900,
                }
            ]
        }
    )


class CurrentUserResponse(BaseModel):
    user: UserRead
    roles: list[str]
    permissions: list[str]

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "user": {
                        "id": "00000000-0000-0000-0000-000000000001",
                        "nim_nip": "20240001",
                        "name": "Mahasiswa Contoh",
                        "email": "mahasiswa@example.ac.id",
                        "is_active": True,
                    },
                    "roles": ["mahasiswa"],
                    "permissions": ["aspirations:create", "feedback:create"],
                }
            ]
        }
    )


class LogoutResponse(BaseModel):
    message: str = "Berhasil keluar."


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=8, max_length=256)


class ChangePasswordResponse(BaseModel):
    message: str = "Kata sandi berhasil diperbarui."
