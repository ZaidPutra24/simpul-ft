from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.modules.auth.enums import RoleCode


class UserCreate(BaseModel):
    nim_nip: str = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)
    prodi_code: str | None = Field(default=None, max_length=50)
    role_codes: list[RoleCode] = Field(min_length=1)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "nim_nip": "20240001",
                    "name": "Mahasiswa Contoh",
                    "email": "mahasiswa@example.ac.id",
                    "password": "password-awal",
                    "prodi_code": "PRODI-TEST",
                    "role_codes": ["mahasiswa"],
                }
            ]
        }
    )


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    email: EmailStr | None = None
    prodi_code: str | None = Field(default=None, max_length=50)
    role_codes: list[RoleCode] | None = Field(default=None, min_length=1)
    is_active: bool | None = None

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "role_codes": ["petugas_simpul"],
                    "is_active": True,
                }
            ]
        }
    )


class UserAdminRead(BaseModel):
    id: UUID
    nim_nip: str
    name: str
    email: EmailStr
    prodi_code: str | None
    role_codes: list[str]
    is_active: bool

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "id": "00000000-0000-0000-0000-000000000001",
                    "nim_nip": "20240001",
                    "name": "Mahasiswa Contoh",
                    "email": "mahasiswa@example.ac.id",
                    "prodi_code": "PRODI-TEST",
                    "role_codes": ["mahasiswa"],
                    "is_active": True,
                }
            ]
        }
    )


class CSVImportRequest(BaseModel):
    csv_content: str = Field(min_length=1, max_length=5_000_000)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "csv_content": (
                        "nim_nip,name,email,prodi_code,initial_password\n"
                        "20240001,Mahasiswa Contoh,mahasiswa@example.ac.id,"
                        "PRODI-TEST,password-awal"
                    )
                }
            ]
        }
    )


class CSVRowFailure(BaseModel):
    row_number: int
    code: str


class CSVImportResponse(BaseModel):
    imported_count: int
    failed_rows: list[CSVRowFailure]

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "imported_count": 1,
                    "failed_rows": [{"row_number": 3, "code": "duplicate_identifier"}],
                }
            ]
        }
    )
