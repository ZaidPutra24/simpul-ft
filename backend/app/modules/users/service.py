import csv
import io
from uuid import UUID

from argon2 import PasswordHasher
from email_validator import EmailNotValidError, validate_email
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role, StudyProgram, User, UserRole
from app.modules.users.repository import UserRepository
from app.modules.users.schema import (
    CSVImportResponse,
    CSVRowFailure,
    UserAdminRead,
    UserCreate,
    UserUpdate,
)

_PASSWORD_HASHER = PasswordHasher()
_CSV_HEADERS = {"nim_nip", "name", "email", "prodi_code", "initial_password"}


class UserService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.users = UserRepository(session)

    def list_users(self, *, offset: int, limit: int) -> list[UserAdminRead]:
        return [self._read(user) for user in self.users.list(offset=offset, limit=limit)]

    def create_user(self, payload: UserCreate) -> UserAdminRead:
        self._ensure_unique(payload.nim_nip, str(payload.email))
        program = self._get_program(payload.prodi_code)
        roles = self._get_roles({role.value for role in payload.role_codes})
        user = User(
            nim_nip=payload.nim_nip.strip(),
            name=payload.name.strip(),
            email=str(payload.email).strip().lower(),
            password_hash=_PASSWORD_HASHER.hash(payload.password),
            prodi_id=program.id if program is not None else None,
            is_active=True,
        )
        self.users.add(user)
        for role in roles:
            user.roles.append(UserRole(role=role))
        try:
            self.session.commit()
        except IntegrityError:
            self.session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Akun dengan identitas tersebut sudah ada.",
            ) from None
        return self._read(self.users.get(user.id) or user)

    def update_user(self, user_id: UUID, payload: UserUpdate) -> UserAdminRead:
        user = self.users.get(user_id)
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Akun tidak ditemukan."
            )
        changed = payload.model_fields_set
        if "name" in changed:
            if payload.name is None:
                raise HTTPException(status_code=422, detail="Nama tidak boleh kosong.")
            user.name = payload.name.strip()
        if "email" in changed:
            if payload.email is None:
                raise HTTPException(status_code=422, detail="Email tidak boleh kosong.")
            normalized_email = str(payload.email).strip().lower()
            existing = self.users.get_by_email(normalized_email)
            if existing is not None and existing.id != user.id:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Akun dengan identitas tersebut sudah ada.",
                )
            user.email = normalized_email
        if "prodi_code" in changed:
            program = self._get_program(payload.prodi_code)
            user.prodi_id = program.id if program is not None else None
        if "role_codes" in changed:
            if payload.role_codes is None:
                raise HTTPException(status_code=422, detail="Daftar role tidak boleh kosong.")
            roles = self._get_roles({role.value for role in payload.role_codes})
            for assignment in list(user.roles):
                self.session.delete(assignment)
            self.session.flush()
            for role in roles:
                user.roles.append(UserRole(role=role))
        if "is_active" in changed:
            if payload.is_active is None:
                raise HTTPException(status_code=422, detail="Status akun tidak valid.")
            user.is_active = payload.is_active
        self.session.commit()
        return self._read(self.users.get(user.id) or user)

    def import_students(self, csv_content: str) -> CSVImportResponse:
        reader = csv.DictReader(io.StringIO(csv_content.lstrip("\ufeff"), newline=""))
        if reader.fieldnames is None:
            raise HTTPException(status_code=422, detail="Header CSV tidak valid.")
        reader.fieldnames = [name.strip() for name in reader.fieldnames]
        if len(reader.fieldnames) != len(_CSV_HEADERS) or set(reader.fieldnames) != _CSV_HEADERS:
            raise HTTPException(status_code=422, detail="Header CSV tidak valid.")

        student_role = self._get_roles({RoleCode.MAHASISWA.value})[0]
        imported_count = 0
        failed_rows: list[CSVRowFailure] = []
        seen_identifiers: set[str] = set()
        seen_emails: set[str] = set()

        try:
            for row_number, row in enumerate(reader, start=2):
                failure = self._validate_csv_row(
                    row,
                    row_number,
                    seen_identifiers,
                    seen_emails,
                )
                if failure is not None:
                    failed_rows.append(failure)
                    continue

                nim_nip = row["nim_nip"].strip()
                name = row["name"].strip()
                email = row["email"].strip().lower()
                prodi_code = row["prodi_code"].strip()
                password = row["initial_password"]
                program = self.users.get_study_program(prodi_code)
                if program is None:
                    failed_rows.append(CSVRowFailure(row_number=row_number, code="unknown_program"))
                    continue
                if (
                    self.users.get_by_nim_nip(nim_nip) is not None
                    or self.users.get_by_email(email) is not None
                ):
                    failed_rows.append(
                        CSVRowFailure(row_number=row_number, code="duplicate_identifier")
                    )
                    continue

                user = User(
                    nim_nip=nim_nip,
                    name=name,
                    email=email,
                    password_hash=_PASSWORD_HASHER.hash(password),
                    prodi_id=program.id,
                    is_active=True,
                )
                try:
                    with self.session.begin_nested():
                        self.session.add(user)
                        self.session.add(UserRole(user=user, role=student_role))
                        self.session.flush()
                except IntegrityError:
                    failed_rows.append(
                        CSVRowFailure(row_number=row_number, code="duplicate_identifier")
                    )
                else:
                    imported_count += 1
            self.session.commit()
        except csv.Error:
            self.session.rollback()
            raise HTTPException(status_code=422, detail="Konten CSV tidak valid.") from None
        return CSVImportResponse(imported_count=imported_count, failed_rows=failed_rows)

    def _validate_csv_row(
        self,
        row: dict[str, str | None],
        row_number: int,
        seen_identifiers: set[str],
        seen_emails: set[str],
    ) -> CSVRowFailure | None:
        if None in row:
            return CSVRowFailure(row_number=row_number, code="invalid_columns")
        values = {key: value.strip() if value is not None else "" for key, value in row.items()}
        if any(not values.get(field) for field in _CSV_HEADERS):
            return CSVRowFailure(row_number=row_number, code="missing_field")
        try:
            email = validate_email(values["email"], check_deliverability=False).normalized.lower()
        except EmailNotValidError:
            return CSVRowFailure(row_number=row_number, code="invalid_email")
        identifier = values["nim_nip"]
        if identifier in seen_identifiers or email in seen_emails:
            return CSVRowFailure(row_number=row_number, code="duplicate_identifier")
        seen_identifiers.add(identifier)
        seen_emails.add(email)
        row["email"] = email
        return None

    def _ensure_unique(self, nim_nip: str, email: str) -> None:
        if (
            self.users.get_by_nim_nip(nim_nip.strip()) is not None
            or self.users.get_by_email(email) is not None
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Akun dengan identitas tersebut sudah ada.",
            )

    def _get_program(self, code: str | None) -> StudyProgram | None:
        if code is None:
            return None
        program = self.users.get_study_program(code.strip())
        if program is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Program studi tidak ditemukan.",
            )
        return program

    def _get_roles(self, role_codes: set[str]) -> list[Role]:
        roles = self.users.get_roles(role_codes)
        if len(roles) != len(role_codes):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Role tidak valid.",
            )
        return roles

    @staticmethod
    def _read(user: User) -> UserAdminRead:
        return UserAdminRead(
            id=user.id,
            nim_nip=user.nim_nip,
            name=user.name,
            email=user.email,
            prodi_code=user.study_program.code if user.study_program else None,
            role_codes=sorted(assignment.role.code.value for assignment in user.roles),
            is_active=user.is_active,
        )
