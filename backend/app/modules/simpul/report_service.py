from __future__ import annotations

import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app.core.authorization import current_user_roles
from app.core.config import settings
from app.modules.audit.models import AuditLog
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import User
from app.modules.auth.repository import UserRepository
from app.modules.files.models import StoredFile
from app.modules.files.security import (
    EvidenceError,
    run_malware_scan,
    store_evidence_file,
    validate_and_process_evidence,
)
from app.modules.notifications.service import NotificationService
from app.modules.simpul.enums import IdentityMode, ReportStatus
from app.modules.simpul.models import (
    Report,
    ReportAssignment,
    ReportAttachment,
    ReportCategory,
    ReportMessage,
    ReportStatusHistory,
)
from app.modules.simpul.rate_limit import rate_limiter
from app.modules.simpul.repository import SimpulRepository
from app.modules.simpul.schema import (
    AssignmentRead,
    AssignmentRequest,
    CancelResponse,
    MessageCreateRequest,
    ReportCategoryRead,
    ReportCreated,
    ReportDetailRead,
    ReportMessageRead,
    ReportQueueItemRead,
    ReportStaffDetailRead,
    ReportSummaryRead,
    ReportTrackRead,
    StaffOfficerRead,
    StatusUpdateRequest,
    TimelineItemRead,
)

_PIN_HASHER = PasswordHasher()
_DUMMY_PIN_HASH = _PIN_HASHER.hash("000000")
_ALLOWED_URGENCY = frozenset({"rendah", "normal", "tinggi"})
_MAX_TICKET_ATTEMPTS = 6
_TRACK_TOKEN_TTL_SECONDS = 30 * 60
_TRACK_TOKEN_TYPE = "report_track"

# State machine status (SRS aturan bisnis: transisi dicatat, transisi lain ditolak).
_ALLOWED_TRANSITIONS: dict[ReportStatus, set[ReportStatus]] = {
    ReportStatus.DIAJUKAN: {ReportStatus.DIVERIFIKASI, ReportStatus.DITOLAK},
    ReportStatus.DIVERIFIKASI: {ReportStatus.DITUGASKAN, ReportStatus.DITOLAK},
    ReportStatus.DITUGASKAN: {ReportStatus.DALAM_PENANGANAN},
    ReportStatus.DALAM_PENANGANAN: {ReportStatus.MENUNGGU_PELAPOR, ReportStatus.SELESAI},
    ReportStatus.MENUNGGU_PELAPOR: {ReportStatus.DALAM_PENANGANAN, ReportStatus.SELESAI},
    ReportStatus.SELESAI: {ReportStatus.DITUTUP},
    ReportStatus.DITOLAK: set(),
    ReportStatus.DITUTUP: set(),
    ReportStatus.DIBATALKAN: set(),
}


def _track_secret() -> bytes:
    if settings.jwt_secret_key is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Pelacakan belum dikonfigurasi.",
        )
    return settings.jwt_secret_key.get_secret_value().encode("utf-8")


def _response_due_at(is_sensitive: bool, created_at: datetime) -> datetime:
    """Sensitif: 1 x 24 jam; lainnya: 3 hari kerja (Senin-Jumat)."""
    if is_sensitive:
        return created_at + timedelta(hours=24)
    due = created_at
    remaining = 3
    while remaining > 0:
        due += timedelta(days=1)
        if due.weekday() < 5:
            remaining -= 1
    return due


def _generate_ticket_no() -> str:
    return f"SFT-{secrets.token_hex(12).upper()}"


def _generate_pin() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _verify_pin(stored_hash: str, pin: str) -> bool:
    try:
        return _PIN_HASHER.verify(stored_hash, pin)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def _create_track_session_token(report: Report) -> str:
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "sub": str(report.id),
            "ticket_no": report.ticket_no,
            "typ": _TRACK_TOKEN_TYPE,
            "iat": now,
            "exp": now + timedelta(seconds=_TRACK_TOKEN_TTL_SECONDS),
        },
        _track_secret(),
        algorithm="HS256",
    )


def _decode_track_session_token(token: str) -> tuple[UUID, str]:
    try:
        claims = jwt.decode(
            token,
            _track_secret(),
            algorithms=["HS256"],
            options={"require": ["exp", "iat", "sub", "typ", "ticket_no"]},
        )
    except jwt.InvalidTokenError as error:
        raise ValueError("Invalid track token.") from error
    if claims.get("typ") != _TRACK_TOKEN_TYPE:
        raise ValueError("Invalid track token.")
    try:
        return UUID(str(claims["sub"])), str(claims["ticket_no"]).upper()
    except (TypeError, ValueError) as error:
        raise ValueError("Invalid track token.") from error


class ReportService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.repository = SimpulRepository(session)

    def list_categories(self) -> list[ReportCategoryRead]:
        return [ReportCategoryRead.model_validate(c) for c in self.repository.list_categories()]

    def create_report(
        self,
        *,
        category_code: str,
        identity_mode: IdentityMode,
        description: str,
        location: str,
        incident_at: datetime,
        related_party: str,
        contact_pref: str,
        urgency: str,
        evidence: list[tuple[str, bytes]],
        user: User | None,
        client_ip: str,
    ) -> ReportCreated:
        rate_limiter.check("report_create", client_ip)

        category = self.repository.get_category_by_code(category_code)
        if category is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Kategori tidak ditemukan.",
            )
        is_anonymous = identity_mode == IdentityMode.ANONIM
        if is_anonymous and not category.allow_anonymous:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Kategori ini tidak mengizinkan laporan anonim.",
            )
        if not is_anonymous and user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Autentikasi diperlukan untuk mode identitas ini.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        if urgency not in _ALLOWED_URGENCY:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Tingkat urgensi tidak valid.",
            )
        if incident_at > datetime.now(UTC) + timedelta(minutes=5):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Waktu kejadian tidak boleh di masa depan.",
            )
        if len(evidence) > settings.evidence_max_files:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=f"Maksimal {settings.evidence_max_files} berkas bukti.",
            )

        processed_evidence: list[tuple[str, str, bytes]] = []
        for original_name, content in evidence:
            # Reject overly large uploads before processing bytes.
            if len(content) > settings.evidence_max_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    detail="Ukuran berkas melebihi batas 20 MB.",
                )
            try:
                clean_content, mime_type = validate_and_process_evidence(
                    content,
                    is_anonymous=is_anonymous,
                )
            except EvidenceError as error:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail=str(error),
                ) from None
            processed_evidence.append((original_name[:255], mime_type, clean_content))

        pin = _generate_pin()
        pin_hash = _PIN_HASHER.hash(pin)
        uploaded_by = None if is_anonymous else (user.id if user else None)
        reporter_id = None if is_anonymous else (user.id if user else None)
        stored_keys: list[str] = []

        try:
            for _, mime_type, clean_content in processed_evidence:
                stored_keys.append(store_evidence_file(clean_content, mime_type))

            report, _file_ids = self._insert_report(
                category=category,
                identity_mode=identity_mode,
                description=description,
                location=location,
                incident_at=incident_at,
                related_party=related_party,
                contact_pref=contact_pref,
                urgency=urgency,
                pin_hash=pin_hash,
                reporter_id=reporter_id,
                uploaded_by=uploaded_by,
                evidence=processed_evidence,
                stored_keys=stored_keys,
            )
        except Exception:
            for key in stored_keys:
                (settings.evidence_storage_dir / key).unlink(missing_ok=True)
            raise

        return ReportCreated(
            ticket_no=report.ticket_no,
            access_pin=pin,
            identity_mode=report.identity_mode,
            status=report.status,
            created_at=report.created_at,
        )

    def _insert_report(
        self,
        *,
        category: ReportCategory,
        identity_mode: IdentityMode,
        description: str,
        location: str,
        incident_at: datetime,
        related_party: str,
        contact_pref: str,
        urgency: str,
        pin_hash: str,
        reporter_id: UUID | None,
        uploaded_by: UUID | None,
        evidence: list[tuple[str, str, bytes]],
        stored_keys: list[str],
    ) -> tuple[Report, list[UUID]]:
        for attempt in range(_MAX_TICKET_ATTEMPTS):
            ticket_no = _generate_ticket_no()
            report = Report(
                ticket_no=ticket_no,
                category_id=category.id,
                identity_mode=identity_mode,
                reporter_id=reporter_id,
                access_pin_hash=pin_hash,
                description=description,
                location=location,
                incident_at=incident_at,
                related_party=related_party,
                contact_pref=contact_pref,
                status=ReportStatus.DIAJUKAN,
                urgency=urgency,
                response_due_at=_response_due_at(category.is_sensitive, datetime.now(UTC)),
            )
            files = [
                StoredFile(
                    storage_key=key,
                    original_name=name,
                    mime_type=mime_type,
                    size=len(content),
                    uploaded_by=uploaded_by,
                )
                for (name, mime_type, content), key in zip(evidence, stored_keys, strict=True)
            ]
            try:
                with self.session.begin_nested():
                    self.session.add(report)
                    self.session.flush()
                    for stored_file in files:
                        self.session.add(stored_file)
                    self.session.flush()
                    for stored_file in files:
                        self.session.add(
                            ReportAttachment(report_id=report.id, file_id=stored_file.id)
                        )
                    self.session.add(
                        ReportStatusHistory(
                            report_id=report.id,
                            from_status=None,
                            to_status=ReportStatus.DIAJUKAN,
                            actor_id=reporter_id,
                            note="Laporan diterima.",
                        )
                    )
                self.session.commit()
                return report, [stored_file.id for stored_file in files]
            except (IntegrityError, OperationalError) as error:
                # begin_nested() sudah mengembalikan savepoint; rollback() di sini
                # akan membatalkan transaksi induk (termasuk transaksi tes).
                errno = getattr(error.orig, "errno", None)
                is_deadlock = isinstance(error, OperationalError) and errno == 1213
                is_ticket_collision = "ticket_no" in str(error.orig).lower()
                if not (is_ticket_collision or is_deadlock):
                    raise
                if attempt == _MAX_TICKET_ATTEMPTS - 1:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Gagal membuat nomor tiket unik. Coba lagi.",
                    ) from None
                if is_deadlock:
                    self.session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Gagal membuat nomor tiket unik. Coba lagi.",
        )

    def track_report(self, ticket_no: str, access_pin: str, client_ip: str) -> ReportTrackRead:
        rate_limiter.check("report_track", client_ip)
        normalized_ticket = ticket_no.strip().upper()
        if rate_limiter.is_limited("track_failure", normalized_ticket):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Terlalu banyak percobaan. Coba lagi nanti.",
            )
        report = self.repository.get_report_by_ticket(normalized_ticket)
        stored_hash = report.access_pin_hash if report is not None else _DUMMY_PIN_HASH
        pin_ok = _verify_pin(stored_hash, access_pin.strip())
        if report is None or not pin_ok:
            # Batasi percobaan gagal per tiket (kunci HMAC di memori) tanpa bocor keberadaan.
            rate_limiter.record("track_failure", normalized_ticket)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Tiket atau PIN tidak valid.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        track_session_token = _create_track_session_token(report)
        return ReportTrackRead(
            ticket_no=report.ticket_no,
            category_code=report.category.code,
            category_name=report.category.name,
            identity_mode=report.identity_mode,
            status=report.status,
            urgency=report.urgency,
            description=report.description,
            location=report.location,
            incident_at=report.incident_at,
            related_party=report.related_party,
            contact_pref=report.contact_pref,
            created_at=report.created_at,
            evidence_file_ids=self._attachment_ids(report),
            track_session_token=track_session_token,
            track_session_expires_in=_TRACK_TOKEN_TTL_SECONDS,
        )

    def list_my_reports(self, user: User) -> list[ReportSummaryRead]:
        reports = self.repository.list_reports_by_reporter(user.id)
        return [
            ReportSummaryRead(
                ticket_no=report.ticket_no,
                category_code=report.category.code,
                category_name=report.category.name,
                identity_mode=report.identity_mode,
                status=report.status,
                urgency=report.urgency,
                created_at=report.created_at,
                updated_at=report.updated_at,
            )
            for report in reports
        ]

    def _resolve_reporter_access(
        self,
        ticket_no: str,
        *,
        user: User | None,
        track_session_token: str | None,
    ) -> Report:
        normalized_ticket = ticket_no.strip().upper()
        report = self.repository.get_report_by_ticket(normalized_ticket)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Laporan tidak ditemukan.",
            )

        if user is not None:
            if report.reporter_id is not None and report.reporter_id == user.id:
                return report
            # User login tapi bukan pemilik: jangan bocorkan akses.
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Akses ditolak.",
            )

        if track_session_token:
            try:
                report_id, token_ticket = _decode_track_session_token(track_session_token)
            except ValueError:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Sesi pelacakan tidak valid atau kedaluwarsa.",
                    headers={"WWW-Authenticate": "Bearer"},
                ) from None
            if report_id == report.id and token_ticket == report.ticket_no:
                return report
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Akses ditolak.",
            )

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autentikasi diperlukan.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    def get_report_detail(
        self,
        ticket_no: str,
        *,
        user: User | None,
        track_session_token: str | None,
    ) -> ReportDetailRead:
        report = self._resolve_reporter_access(
            ticket_no, user=user, track_session_token=track_session_token
        )
        history = self.repository.list_status_history(report.id)
        messages = self.repository.list_messages(report.id, include_internal=False)
        timeline = [
            TimelineItemRead(
                kind="status",
                at=item.created_at,
                status=item.to_status,
                from_status=item.from_status,
                to_status=item.to_status,
            )
            for item in history
        ]
        return ReportDetailRead(
            ticket_no=report.ticket_no,
            category_code=report.category.code,
            category_name=report.category.name,
            identity_mode=report.identity_mode,
            status=report.status,
            urgency=report.urgency,
            description=report.description,
            location=report.location,
            incident_at=report.incident_at,
            related_party=report.related_party,
            contact_pref=report.contact_pref,
            created_at=report.created_at,
            updated_at=report.updated_at,
            evidence_file_ids=self._attachment_ids(report),
            timeline=timeline,
            messages=[
                ReportMessageRead(
                    id=message.id,
                    sender_type=message.sender_type,
                    body=message.body,
                    created_at=message.created_at,
                    is_self=message.sender_type == "reporter",
                )
                for message in messages
            ],
        )

    def add_reporter_message(
        self,
        ticket_no: str,
        *,
        payload: MessageCreateRequest,
        user: User | None,
        track_session_token: str | None,
    ) -> ReportMessageRead:
        report = self._resolve_reporter_access(
            ticket_no, user=user, track_session_token=track_session_token
        )
        if report.status in {ReportStatus.DIBATALKAN, ReportStatus.DITUTUP}:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Laporan sudah ditutup.",
            )
        message = ReportMessage(
            report_id=report.id,
            sender_id=user.id if user is not None else None,
            sender_type="reporter",
            body=payload.body.strip(),
            is_internal=False,
        )
        self.repository.add_message(message)
        notifier = NotificationService(self.session)
        recipients = set(self.repository.list_active_officer_ids(report.id))
        if report.category.is_sensitive:
            recipients |= notifier.users_with_role(RoleCode.SATGAS_PPKPT.value)
        elif not recipients:
            recipients = notifier.users_with_role(RoleCode.ADMIN_SIMPUL.value)
        if report.reported_user_id is not None:
            recipients.discard(report.reported_user_id)
        notifier.notify(recipients, "new_message", exclude=user.id if user else None)
        self.session.commit()
        self.session.refresh(message)
        return ReportMessageRead(
            id=message.id,
            sender_type=message.sender_type,
            body=message.body,
            created_at=message.created_at,
            is_self=True,
        )

    def add_staff_message(
        self, report_id: UUID, *, payload: MessageCreateRequest, user: User
    ) -> ReportMessageRead:
        roles = set(current_user_roles(user, self.session))
        if not roles.intersection(
            {
                RoleCode.ADMIN_SIMPUL.value,
                RoleCode.PETUGAS_SIMPUL.value,
                RoleCode.SATGAS_PPKPT.value,
                RoleCode.SUPER_ADMIN.value,
            }
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        report = self.repository.get_report_by_id(report_id)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )
        if report.category.is_sensitive and not roles.intersection(
            {RoleCode.SATGAS_PPKPT.value, RoleCode.SUPER_ADMIN.value}
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        if RoleCode.PETUGAS_SIMPUL.value in roles and not roles.intersection(
            {RoleCode.ADMIN_SIMPUL.value, RoleCode.SATGAS_PPKPT.value, RoleCode.SUPER_ADMIN.value}
        ):
            if not self.repository.is_officer_assigned(report.id, user.id):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        if report.reported_user_id == user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        if not payload.body.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Isi pesan wajib diisi."
            )
        message = ReportMessage(
            report_id=report.id,
            sender_id=user.id,
            sender_type="officer",
            body=payload.body.strip(),
            is_internal=False,
        )
        self.repository.add_message(message)
        recipients = {report.reporter_id} if report.reporter_id else set()
        if report.reported_user_id is not None:
            recipients.discard(report.reported_user_id)
        NotificationService(self.session).notify(recipients, "new_message", exclude=user.id)
        self.session.commit()
        self.session.refresh(message)
        return ReportMessageRead(
            id=message.id,
            sender_type=message.sender_type,
            body=message.body,
            created_at=message.created_at,
            is_self=False,
        )

    def add_reporter_evidence(
        self,
        ticket_no: str,
        *,
        evidence: list[tuple[str, bytes]],
        user: User | None,
        track_session_token: str | None,
    ) -> list[UUID]:
        report = self._resolve_reporter_access(
            ticket_no, user=user, track_session_token=track_session_token
        )
        if report.status != ReportStatus.DIAJUKAN:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Bukti hanya dapat ditambah selama status diajukan.",
            )
        if not evidence:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Berkas bukti wajib diisi.",
            )
        if len(report.attachments) + len(evidence) > settings.evidence_max_files:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=f"Maksimal {settings.evidence_max_files} berkas bukti.",
            )

        is_anonymous = report.identity_mode == IdentityMode.ANONIM
        processed: list[tuple[str, str, bytes]] = []
        for original_name, content in evidence:
            if len(content) > settings.evidence_max_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    detail="Ukuran berkas melebihi batas 20 MB.",
                )
            try:
                clean_content, mime_type = validate_and_process_evidence(
                    content, is_anonymous=is_anonymous
                )
            except EvidenceError as error:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)
                ) from None
            processed.append((original_name[:255], mime_type, clean_content))

        stored_keys: list[str] = []
        try:
            for _, mime_type, clean_content in processed:
                stored_keys.append(store_evidence_file(clean_content, mime_type))
            file_ids: list[UUID] = []
            for (name, mime_type, content), key in zip(processed, stored_keys, strict=True):
                stored_file = StoredFile(
                    storage_key=key,
                    original_name=name,
                    mime_type=mime_type,
                    size=len(content),
                    uploaded_by=None if is_anonymous else (user.id if user else None),
                )
                self.session.add(stored_file)
                self.session.flush()
                self.repository.link_attachment(report.id, stored_file.id)
                file_ids.append(stored_file.id)
            self.session.commit()
            return file_ids
        except Exception:
            for key in stored_keys:
                (settings.evidence_storage_dir / key).unlink(missing_ok=True)
            raise

    def cancel_report(
        self,
        ticket_no: str,
        *,
        user: User | None,
        track_session_token: str | None,
    ) -> CancelResponse:
        report = self._resolve_reporter_access(
            ticket_no, user=user, track_session_token=track_session_token
        )
        if report.status != ReportStatus.DIAJUKAN:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Laporan hanya dapat dibatalkan selama status diajukan.",
            )
        old_status = report.status
        report.status = ReportStatus.DIBATALKAN
        report.closed_at = datetime.now(UTC)
        self.repository.add_status_history(
            ReportStatusHistory(
                report_id=report.id,
                from_status=old_status,
                to_status=ReportStatus.DIBATALKAN,
                actor_id=user.id if user else None,
                note="Dibatalkan oleh pelapor.",
            )
        )
        notifier = NotificationService(self.session)
        recipients = set(self.repository.list_active_officer_ids(report.id))
        if report.reported_user_id is not None:
            recipients.discard(report.reported_user_id)
        notifier.notify(recipients, "status_changed", exclude=user.id if user else None)
        self.session.commit()
        return CancelResponse(
            ticket_no=report.ticket_no,
            status=report.status,
            message="Laporan dibatalkan.",
        )

    @staticmethod
    def _attachment_ids(report: Report) -> list[UUID]:
        return [
            attachment.file_id for attachment in sorted(report.attachments, key=lambda a: a.file_id)
        ]

    def verify_pin(self, report: Report, access_pin: str | None) -> bool:
        if not access_pin:
            return False
        return _verify_pin(report.access_pin_hash, access_pin.strip())

    def authorize_evidence_access(
        self,
        report: Report,
        *,
        user: User | None,
        access_pin: str | None,
    ) -> None:
        if self.verify_pin(report, access_pin):
            return
        if user is None or not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Autentikasi diperlukan.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        roles = set(current_user_roles(user, self.session))
        if report.category.is_sensitive:
            allowed = {
                RoleCode.SATGAS_PPKPT.value,
                RoleCode.SUPER_ADMIN.value,
                RoleCode.AUDITOR.value,
            }
        else:
            allowed = {
                RoleCode.ADMIN_SIMPUL.value,
                RoleCode.SATGAS_PPKPT.value,
                RoleCode.SUPER_ADMIN.value,
                RoleCode.AUDITOR.value,
            }
            if self.repository.is_officer_assigned(report.id, user.id):
                allowed.add(RoleCode.PETUGAS_SIMPUL.value)
        if not roles.intersection(allowed):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Akses ditolak.",
            )

    def record_evidence_access(self, report: Report, user: User | None) -> None:
        """Catat akses kasus sensitif (NFR-04) tanpa IP, PIN, atau Identitas pelapor anonim."""
        if not report.category.is_sensitive:
            return
        self.session.add(
            AuditLog(
                actor_id=user.id if user else None,
                action="report.evidence.download",
                entity="report",
                entity_id=report.id,
                metadata_json={},
            )
        )
        self.session.commit()

    def get_evidence(self, report: Report, file_id: UUID) -> StoredFile:
        if not self.repository.has_attachment(report.id, file_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Berkas bukti tidak ditemukan.",
            )
        stored_file = self.repository.get_file(file_id)
        if stored_file is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Berkas bukti tidak ditemukan.",
            )
        return stored_file

    # --- Tahap 6: alur petugas ---

    def _audit(self, *, actor: User | None, action: str, entity: str, entity_id: UUID) -> None:
        self.session.add(
            AuditLog(
                actor_id=actor.id if actor else None,
                action=action,
                entity=entity,
                entity_id=entity_id,
                metadata_json={},
            )
        )

    @staticmethod
    def _is_admin_simpul(roles: set[str]) -> bool:
        return RoleCode.ADMIN_SIMPUL.value in roles

    @staticmethod
    def _is_satgas(roles: set[str]) -> bool:
        return RoleCode.SATGAS_PPKPT.value in roles

    @staticmethod
    def _is_super_admin(roles: set[str]) -> bool:
        return RoleCode.SUPER_ADMIN.value in roles

    @staticmethod
    def _is_auditor(roles: set[str]) -> bool:
        return RoleCode.AUDITOR.value in roles

    def _staff_roles(self, user: User) -> set[str]:
        return set(current_user_roles(user, self.session))

    def _assert_can_read_report(self, report: Report, user: User) -> set[str]:
        roles = self._staff_roles(user)
        if report.category.is_sensitive:
            allowed = {
                RoleCode.SATGAS_PPKPT.value,
                RoleCode.SUPER_ADMIN.value,
                RoleCode.AUDITOR.value,
            }
            if not roles.intersection(allowed):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
            if report.reported_user_id == user.id:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
            return roles

        # non-sensitive
        allowed = {
            RoleCode.ADMIN_SIMPUL.value,
            RoleCode.SATGAS_PPKPT.value,
            RoleCode.SUPER_ADMIN.value,
            RoleCode.AUDITOR.value,
        }
        if self.repository.is_officer_assigned(report.id, user.id):
            allowed.add(RoleCode.PETUGAS_SIMPUL.value)
        if not roles.intersection(allowed):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        # Pihak terlapor tidak boleh mengakses laporan.
        if report.reported_user_id == user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        return roles

    def list_queue(
        self,
        *,
        user: User,
        status_filter: str | None,
        category_code: str | None,
        urgency: str | None,
        date_from: datetime | None,
        date_to: datetime | None,
        offset: int,
        limit: int,
    ) -> list[ReportQueueItemRead]:
        roles = self._staff_roles(user)
        allowed = {
            RoleCode.ADMIN_SIMPUL.value,
            RoleCode.PETUGAS_SIMPUL.value,
            RoleCode.SATGAS_PPKPT.value,
            RoleCode.SUPER_ADMIN.value,
            RoleCode.AUDITOR.value,
        }
        if not roles.intersection(allowed):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        exclude_sensitive = self._is_admin_simpul(roles) and not (
            self._is_satgas(roles) or self._is_super_admin(roles) or self._is_auditor(roles)
        )
        officer_id = None
        if RoleCode.PETUGAS_SIMPUL.value in roles and not roles.intersection(
            {
                RoleCode.ADMIN_SIMPUL.value,
                RoleCode.SATGAS_PPKPT.value,
                RoleCode.SUPER_ADMIN.value,
                RoleCode.AUDITOR.value,
            }
        ):
            officer_id = user.id

        reports = self.repository.list_reports_for_queue(
            status=status_filter,
            category_code=category_code,
            urgency=urgency,
            date_from=date_from,
            date_to=date_to,
            exclude_sensitive=exclude_sensitive,
            officer_id=officer_id,
            offset=offset,
            limit=limit,
        )
        user_repo = UserRepository(self.session)
        items: list[ReportQueueItemRead] = []
        for report in reports:
            active_assignment = self.repository.get_active_assignment(report.id)
            reporter_name: str | None = None
            if report.identity_mode == IdentityMode.TERBUKA and report.reporter_id is not None:
                reporter_user = user_repo.get_by_id(report.reporter_id)
                if reporter_user is not None:
                    reporter_name = reporter_user.name
            items.append(
                ReportQueueItemRead(
                    id=report.id,
                    ticket_no=report.ticket_no,
                    category_code=report.category.code,
                    category_name=report.category.name,
                    is_sensitive=report.category.is_sensitive,
                    identity_mode=report.identity_mode,
                    status=report.status,
                    urgency=report.urgency,
                    incident_at=report.incident_at,
                    created_at=report.created_at,
                    updated_at=report.updated_at,
                    assigned_officer_id=active_assignment.officer_id if active_assignment else None,
                    reporter_name=reporter_name,
                    location=report.location,
                )
            )
        return items

    def get_staff_report_detail(self, report_id: UUID, *, user: User) -> ReportStaffDetailRead:
        report = self.repository.get_report_by_id(report_id)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )
        roles = self._assert_can_read_report(report, user)

        # Pihak terlapor tidak boleh mengakses.
        if report.reported_user_id == user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        # Identitas RAHASIA hanya terlihat oleh petugas berwenang yang ditugaskan.
        reporter_id = report.reporter_id
        if report.identity_mode == IdentityMode.RAHASIA:
            is_assigned = self.repository.is_officer_assigned(report.id, user.id)
            is_privileged = bool(
                roles.intersection({RoleCode.SATGAS_PPKPT.value, RoleCode.SUPER_ADMIN.value})
            )
            if not (is_assigned or is_privileged):
                reporter_id = None
            # setiap pembukaan dicatat
            self._audit(
                actor=user, action="report.identity.view", entity="report", entity_id=report.id
            )

        if report.category.is_sensitive:
            self._audit(
                actor=user, action="report.sensitive.read", entity="report", entity_id=report.id
            )

        self.session.commit()
        active_assignment = self.repository.get_active_assignment(report.id)
        timeline, messages = self._staff_timeline_and_messages(report.id, user.id)
        reporter_user = (
            UserRepository(self.session).get_by_id(reporter_id) if reporter_id is not None else None
        )
        return ReportStaffDetailRead(
            ticket_no=report.ticket_no,
            category_code=report.category.code,
            category_name=report.category.name,
            is_sensitive=report.category.is_sensitive,
            identity_mode=report.identity_mode,
            status=report.status,
            urgency=report.urgency,
            description=report.description,
            location=report.location,
            incident_at=report.incident_at,
            related_party=report.related_party,
            contact_pref=report.contact_pref,
            created_at=report.created_at,
            updated_at=report.updated_at,
            first_response_at=report.first_response_at,
            closed_at=report.closed_at,
            reporter_id=reporter_id,
            reporter_name=reporter_user.name if reporter_user is not None else None,
            reported_user_id=report.reported_user_id,
            assigned_officer_id=active_assignment.officer_id if active_assignment else None,
            evidence_file_ids=self._attachment_ids(report),
            timeline=timeline,
            messages=messages,
        )

    def update_status(
        self, report_id: UUID, *, payload: StatusUpdateRequest, user: User
    ) -> ReportStaffDetailRead:
        roles = self._staff_roles(user)
        allowed_roles = {
            RoleCode.ADMIN_SIMPUL.value,
            RoleCode.PETUGAS_SIMPUL.value,
            RoleCode.SATGAS_PPKPT.value,
            RoleCode.SUPER_ADMIN.value,
        }
        if not roles.intersection(allowed_roles):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        report = self.repository.get_report_by_id_for_update(report_id)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )

        if report.category.is_sensitive:
            if not roles.intersection({RoleCode.SATGAS_PPKPT.value, RoleCode.SUPER_ADMIN.value}):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        else:
            # Petugas non-sensitif harus ditugaskan.
            if (
                RoleCode.PETUGAS_SIMPUL.value in roles
                and not roles.intersection(
                    {
                        RoleCode.ADMIN_SIMPUL.value,
                        RoleCode.SATGAS_PPKPT.value,
                        RoleCode.SUPER_ADMIN.value,
                    }
                )
                and not self.repository.is_officer_assigned(report.id, user.id)
            ):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        if report.reported_user_id == user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        if payload.to_status == report.status:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Status laporan sudah sama.",
            )
        allowed_next = _ALLOWED_TRANSITIONS.get(report.status, set())
        if payload.to_status not in allowed_next:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Transisi status tidak diizinkan.",
            )
        if payload.to_status == ReportStatus.DITOLAK and not payload.note.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Alasan penolakan wajib diisi.",
            )

        # Petugas menandai akun terlapor saat verifikasi.
        if payload.reported_user_id is not None:
            if (
                report.status != ReportStatus.DIAJUKAN
                or payload.to_status != ReportStatus.DIVERIFIKASI
            ):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Penanda pihak terlapor hanya dapat diisi saat verifikasi.",
                )
            target = self.session.get(User, payload.reported_user_id)
            if target is None or not target.is_active:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Akun terlapor tidak valid.",
                )
            report.reported_user_id = target.id

        now = datetime.now(UTC)
        if report.first_response_at is None and payload.to_status in {
            ReportStatus.DIVERIFIKASI,
            ReportStatus.DITOLAK,
            ReportStatus.DITUGASKAN,
            ReportStatus.DALAM_PENANGANAN,
            ReportStatus.MENUNGGU_PELAPOR,
            ReportStatus.SELESAI,
            ReportStatus.DITUTUP,
        }:
            report.first_response_at = now
            report.response_due_at = None
        if payload.to_status in {ReportStatus.DITOLAK, ReportStatus.SELESAI, ReportStatus.DITUTUP}:
            report.closed_at = now

        from_status = report.status
        report.status = payload.to_status
        report.updated_at = now
        self.repository.add_status_history(
            ReportStatusHistory(
                report_id=report.id,
                from_status=from_status,
                to_status=payload.to_status,
                actor_id=user.id,
                note=payload.note.strip() or "Status diperbarui.",
            )
        )

        action = "report.status.update"
        if report.category.is_sensitive:
            action = "report.sensitive.status.update"
        self._audit(actor=user, action=action, entity="report", entity_id=report.id)
        notifier = NotificationService(self.session)
        recipients = set(self.repository.list_active_officer_ids(report.id))
        if report.reporter_id:
            recipients.add(report.reporter_id)
        if report.reported_user_id is not None:
            recipients.discard(report.reported_user_id)
        notifier.notify(recipients, "status_changed", exclude=user.id)
        self.session.commit()
        # Re-read for detail (not locked now)
        report = self.repository.get_report_by_id(report_id)
        assert report is not None
        return self._staff_detail_from_report(report, user, roles)

    def _staff_timeline_and_messages(
        self, report_id: UUID, user_id: UUID
    ) -> tuple[list[TimelineItemRead], list[ReportMessageRead]]:
        history = self.repository.list_status_history(report_id)
        messages = self.repository.list_messages(report_id, include_internal=True)
        timeline = [
            TimelineItemRead(
                kind="status",
                at=item.created_at,
                status=item.to_status,
                from_status=item.from_status,
                to_status=item.to_status,
            )
            for item in history
        ]
        serialized_messages = [
            ReportMessageRead(
                id=message.id,
                sender_type=message.sender_type,
                body=message.body,
                created_at=message.created_at,
                is_self=message.sender_id == user_id,
            )
            for message in messages
        ]
        return timeline, serialized_messages

    def list_officers(self, *, user: User) -> list[StaffOfficerRead]:
        roles = self._staff_roles(user)
        if not roles.intersection(
            {
                RoleCode.ADMIN_SIMPUL.value,
                RoleCode.SATGAS_PPKPT.value,
                RoleCode.SUPER_ADMIN.value,
            }
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        officer_role_codes = {
            RoleCode.PETUGAS_SIMPUL.value,
            RoleCode.SATGAS_PPKPT.value,
            RoleCode.ADMIN_SIMPUL.value,
            RoleCode.SUPER_ADMIN.value,
        }
        users = UserRepository(self.session).list(offset=0, limit=500)
        result: list[StaffOfficerRead] = []
        for candidate in users:
            if not candidate.is_active:
                continue
            role_codes = sorted(current_user_roles(candidate, self.session))
            if not set(role_codes).intersection(officer_role_codes):
                continue
            result.append(
                StaffOfficerRead(
                    id=candidate.id,
                    name=candidate.name,
                    nim_nip=candidate.nim_nip,
                    role_codes=role_codes,
                )
            )
        return result

    def _staff_detail_from_report(
        self, report: Report, user: User, roles: set[str]
    ) -> ReportStaffDetailRead:
        reporter_id = report.reporter_id
        if report.identity_mode == IdentityMode.RAHASIA:
            is_assigned = self.repository.is_officer_assigned(report.id, user.id)
            is_privileged = bool(
                roles.intersection({RoleCode.SATGAS_PPKPT.value, RoleCode.SUPER_ADMIN.value})
            )
            if not (is_assigned or is_privileged):
                reporter_id = None
        active_assignment = self.repository.get_active_assignment(report.id)
        timeline, messages = self._staff_timeline_and_messages(report.id, user.id)
        reporter_user = (
            UserRepository(self.session).get_by_id(reporter_id) if reporter_id is not None else None
        )
        return ReportStaffDetailRead(
            ticket_no=report.ticket_no,
            category_code=report.category.code,
            category_name=report.category.name,
            is_sensitive=report.category.is_sensitive,
            identity_mode=report.identity_mode,
            status=report.status,
            urgency=report.urgency,
            description=report.description,
            location=report.location,
            incident_at=report.incident_at,
            related_party=report.related_party,
            contact_pref=report.contact_pref,
            created_at=report.created_at,
            updated_at=report.updated_at,
            first_response_at=report.first_response_at,
            closed_at=report.closed_at,
            reporter_id=reporter_id,
            reporter_name=reporter_user.name if reporter_user is not None else None,
            reported_user_id=report.reported_user_id,
            assigned_officer_id=active_assignment.officer_id if active_assignment else None,
            evidence_file_ids=self._attachment_ids(report),
            timeline=timeline,
            messages=messages,
        )

    def change_report_category(
        self, report_id: UUID, *, category_code: str, user: User
    ) -> tuple[int, ReportStaffDetailRead]:
        roles = self._staff_roles(user)
        if not roles.intersection({RoleCode.ADMIN_SIMPUL.value, RoleCode.SUPER_ADMIN.value}):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        report = self.repository.get_report_by_id_for_update(report_id)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )
        if report.category.is_sensitive and not self._is_super_admin(roles):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        category = self.repository.get_category_by_code(category_code)
        if category is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Kategori tidak ditemukan.",
            )
        if category.is_sensitive and not self._is_super_admin(roles):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        report.category = category
        report.updated_at = datetime.now(UTC)
        self.session.commit()
        from app.modules.simpul.mediation_service import MediationService

        cancelled = MediationService(self.session).cancel_running_for_report_if_sensitive(
            report.id, actor=user
        )
        return cancelled, self._staff_detail_from_report(report, user, roles)

    def assign_officer(
        self, report_id: UUID, *, payload: AssignmentRequest, user: User
    ) -> AssignmentRead:
        roles = self._staff_roles(user)
        if not roles.intersection(
            {RoleCode.ADMIN_SIMPUL.value, RoleCode.SATGAS_PPKPT.value, RoleCode.SUPER_ADMIN.value}
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        report = self.repository.get_report_by_id_for_update(report_id)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )

        if report.category.is_sensitive:
            if not roles.intersection({RoleCode.SATGAS_PPKPT.value, RoleCode.SUPER_ADMIN.value}):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        if report.reported_user_id == payload.officer_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Pihak terlapor tidak boleh ditugaskan pada laporan ini.",
            )

        officer = self.session.get(User, payload.officer_id)
        if officer is None or not officer.is_active:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Petugas tidak valid."
            )
        officer_roles = set(UserRepository(self.session).get_roles(officer.id))
        if report.category.is_sensitive:
            if RoleCode.SATGAS_PPKPT.value not in officer_roles:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Petugas tidak valid untuk kasus sensitif.",
                )
        else:
            if RoleCode.PETUGAS_SIMPUL.value not in officer_roles:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Petugas tidak valid.",
                )

        assignment = ReportAssignment(
            report_id=report.id,
            officer_id=officer.id,
            assigned_by=user.id,
            assigned_at=datetime.now(UTC),
        )
        self.repository.add_assignment(assignment)
        self._audit(
            actor=user, action="report.assignment.create", entity="report", entity_id=report.id
        )
        if report.category.is_sensitive:
            self._audit(
                actor=user,
                action="report.sensitive.assignment.create",
                entity="report",
                entity_id=report.id,
            )
        NotificationService(self.session).notify({officer.id}, "assignment", exclude=user.id)
        self.session.commit()
        self.session.refresh(assignment)
        return AssignmentRead(
            report_id=report.id,
            officer_id=officer.id,
            assigned_by=user.id,
            assigned_at=assignment.assigned_at,
        )


__all__ = ["ReportService", "run_malware_scan"]
