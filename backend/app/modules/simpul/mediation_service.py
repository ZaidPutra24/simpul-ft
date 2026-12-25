from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.authorization import current_user_roles
from app.modules.audit.models import AuditLog
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import User
from app.modules.auth.repository import UserRepository
from app.modules.notifications.service import NotificationService
from app.modules.simpul.enums import MediationAgreementStatus, MediationStatus
from app.modules.simpul.models import Mediation, MediationAgreement, Report
from app.modules.simpul.repository import MediationRepository, SimpulRepository
from app.modules.simpul.schema import (
    MediationAgreementRead,
    MediationAgreementRequest,
    MediationAgreementStatusRequest,
    MediationRead,
    MediationRequestCreate,
    MediationResultRequest,
    MediationScheduleRequest,
)

_RUNNING = {MediationStatus.DIAJUKAN, MediationStatus.DIJADWALKAN, MediationStatus.BERLANGSUNG}


def _utcnow() -> datetime:
    return datetime.now(UTC)


class MediationService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.repo = MediationRepository(session)
        self.reports = SimpulRepository(session)

    def _roles(self, user: User) -> set[str]:
        return set(current_user_roles(user, self.session))

    def _audit(self, *, actor: User | None, action: str, entity_id: UUID) -> None:
        self.session.add(
            AuditLog(
                actor_id=actor.id if actor else None,
                action=action,
                entity="mediation",
                entity_id=entity_id,
                metadata_json={},
            )
        )

    def _assert_report_allows_mediation(self, report: Report) -> None:
        # kategori sensitif atau tidak mengizinkan mediasi -> tolak
        if report.category.is_sensitive or not report.category.allow_mediation:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Mediasi tidak tersedia untuk kategori sensitif.",
            )

    def cancel_running_for_report_if_sensitive(
        self, report_id: UUID, *, actor: User | None = None
    ) -> int:
        """Jika kategori laporan sensitif/tidak boleh mediasi, batalkan mediasi berjalan."""
        report = self.repo.get_report(report_id)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )
        if report.category.allow_mediation and not report.category.is_sensitive:
            return 0
        running = self.repo.list_active_mediations_for_report(report_id)
        now = _utcnow()
        for mediation in running:
            mediation.status = MediationStatus.DIBATALKAN
            suffix = (
                "Dibatalkan otomatis: kategori laporan menjadi sensitif/tidak mengizinkan mediasi."
            )
            mediation.result_note = (
                f"{mediation.result_note}\n{suffix}".strip() if mediation.result_note else suffix
            )
            mediation.updated_at = now
            self._audit(
                actor=actor, action="mediation.auto_cancel_sensitive", entity_id=mediation.id
            )
            for agreement in self.repo.list_agreements(mediation.id):
                if agreement.status == MediationAgreementStatus.AKTIF:
                    agreement.status = MediationAgreementStatus.DIBATALKAN
                    agreement.updated_at = now
        if running:
            self.session.commit()
        return len(running)

    def _resolve_reporter_access(
        self, ticket_no: str, *, user: User | None, track_session_token: str | None
    ) -> Report:
        from app.modules.simpul.report_service import ReportService

        return ReportService(self.session)._resolve_reporter_access(
            ticket_no, user=user, track_session_token=track_session_token
        )

    def _to_read(self, mediation: Mediation) -> MediationRead:
        report = self.repo.get_report(mediation.report_id)
        agreements = self.repo.list_agreements(mediation.id)
        return MediationRead(
            id=mediation.id,
            report_id=mediation.report_id,
            ticket_no=report.ticket_no if report else "",
            mediator_id=mediation.mediator_id,
            scheduled_at=mediation.scheduled_at,
            place=mediation.place,
            status=mediation.status,
            result_note=mediation.result_note,
            created_at=mediation.created_at,
            updated_at=mediation.updated_at,
            agreements=[MediationAgreementRead.model_validate(a) for a in agreements],
        )

    def request_mediation(
        self,
        ticket_no: str,
        *,
        payload: MediationRequestCreate,
        user: User | None,
        track_session_token: str | None,
    ) -> MediationRead:
        report = self._resolve_reporter_access(
            ticket_no, user=user, track_session_token=track_session_token
        )
        # defensive: if category became sensitive, cancel running
        self.cancel_running_for_report_if_sensitive(report.id, actor=user)
        # refresh report after possible commit
        report = self.repo.get_report(report.id)
        assert report is not None
        self._assert_report_allows_mediation(report)

        existing = self.repo.list_active_mediations_for_report(report.id)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Mediasi aktif sudah ada untuk laporan ini.",
            )

        mediation = Mediation(
            report_id=report.id,
            mediator_id=None,
            scheduled_at=payload.scheduled_at,
            place=payload.place.strip(),
            status=MediationStatus.DIAJUKAN,
            result_note=payload.note.strip(),
        )
        self.repo.add(mediation)
        self.session.commit()
        self.session.refresh(mediation)
        return self._to_read(mediation)

    def list_mediations(
        self, *, user: User, status_filter: str | None, offset: int, limit: int
    ) -> list[MediationRead]:
        roles = self._roles(user)
        allowed = {
            RoleCode.ADMIN_SIMPUL.value,
            RoleCode.PETUGAS_SIMPUL.value,
            RoleCode.SUPER_ADMIN.value,
            RoleCode.AUDITOR.value,
        }
        if not roles.intersection(allowed):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        items = self.repo.list_mediations(status=status_filter, offset=offset, limit=limit)
        # Sembunyikan mediasi jika laporan berubah sensitif (defensif).
        result: list[MediationRead] = []
        for mediation in items:
            report = self.repo.get_report(mediation.report_id)
            if report is None:
                continue
            if report.category.is_sensitive or not report.category.allow_mediation:
                # Hanya super admin/auditor yang boleh melihat kasus sensitif.
                if not roles.intersection({RoleCode.SUPER_ADMIN.value, RoleCode.AUDITOR.value}):
                    # ensure cancelled
                    continue
            if RoleCode.PETUGAS_SIMPUL.value in roles and not roles.intersection(
                {RoleCode.ADMIN_SIMPUL.value, RoleCode.SUPER_ADMIN.value, RoleCode.AUDITOR.value}
            ):
                # petugas: only assigned to report
                if not self.reports.is_officer_assigned(report.id, user.id):
                    continue
            result.append(self._to_read(mediation))
        return result

    def get_mediation(self, mediation_id: UUID, *, user: User) -> MediationRead:
        roles = self._roles(user)
        allowed = {
            RoleCode.ADMIN_SIMPUL.value,
            RoleCode.PETUGAS_SIMPUL.value,
            RoleCode.SUPER_ADMIN.value,
            RoleCode.AUDITOR.value,
        }
        if not roles.intersection(allowed):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        mediation = self.repo.get_mediation(mediation_id)
        if mediation is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Mediasi tidak ditemukan."
            )
        report = self.repo.get_report(mediation.report_id)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )
        if report.category.is_sensitive or not report.category.allow_mediation:
            if not roles.intersection({RoleCode.SUPER_ADMIN.value, RoleCode.AUDITOR.value}):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        if (
            RoleCode.PETUGAS_SIMPUL.value in roles
            and not roles.intersection(
                {RoleCode.ADMIN_SIMPUL.value, RoleCode.SUPER_ADMIN.value, RoleCode.AUDITOR.value}
            )
            and not self.reports.is_officer_assigned(report.id, user.id)
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        return self._to_read(mediation)

    def schedule_mediation(
        self, mediation_id: UUID, *, payload: MediationScheduleRequest, user: User
    ) -> MediationRead:
        roles = self._roles(user)
        if not roles.intersection({RoleCode.ADMIN_SIMPUL.value, RoleCode.SUPER_ADMIN.value}):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        mediation = self.repo.get_mediation_for_update(mediation_id)
        if mediation is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Mediasi tidak ditemukan."
            )
        report = self.repo.get_report(mediation.report_id)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )

        self._assert_report_allows_mediation(report)
        # defensive
        cancelled = self.cancel_running_for_report_if_sensitive(report.id, actor=user)
        if cancelled:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Mediasi dibatalkan karena kategori laporan sensitif.",
            )

        if mediation.status not in {MediationStatus.DIAJUKAN, MediationStatus.DIJADWALKAN}:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="Mediasi tidak dapat dijadwalkan."
            )

        mediator = self.session.get(User, payload.mediator_id)
        if mediator is None or not mediator.is_active:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Mediator tidak valid."
            )
        mediator_roles = set(UserRepository(self.session).get_roles(mediator.id))
        if not mediator_roles.intersection(
            {RoleCode.PETUGAS_SIMPUL.value, RoleCode.ADMIN_SIMPUL.value}
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Mediator tidak valid."
            )

        mediation.mediator_id = mediator.id
        mediation.scheduled_at = payload.scheduled_at
        mediation.place = payload.place.strip()
        mediation.status = MediationStatus.DIJADWALKAN
        if payload.note.strip():
            mediation.result_note = (
                f"{mediation.result_note}\n{payload.note.strip()}".strip()
                if mediation.result_note
                else payload.note.strip()
            )
        mediation.updated_at = _utcnow()
        self._audit(actor=user, action="mediation.schedule", entity_id=mediation.id)
        recipients = {mediator.id}
        if report.reporter_id:
            recipients.add(report.reporter_id)
        if report.reported_user_id is not None:
            recipients.discard(report.reported_user_id)
        NotificationService(self.session).notify(recipients, "mediation_scheduled", exclude=user.id)
        self.session.commit()
        self.session.refresh(mediation)
        return self._to_read(mediation)

    def update_result(
        self, mediation_id: UUID, *, payload: MediationResultRequest, user: User
    ) -> MediationRead:
        roles = self._roles(user)
        if not roles.intersection(
            {RoleCode.ADMIN_SIMPUL.value, RoleCode.PETUGAS_SIMPUL.value, RoleCode.SUPER_ADMIN.value}
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        mediation = self.repo.get_mediation_for_update(mediation_id)
        if mediation is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Mediasi tidak ditemukan."
            )
        report = self.repo.get_report(mediation.report_id)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )

        self._assert_report_allows_mediation(report)

        # petugas must be assigned
        if (
            RoleCode.PETUGAS_SIMPUL.value in roles
            and not roles.intersection({RoleCode.ADMIN_SIMPUL.value, RoleCode.SUPER_ADMIN.value})
            and not self.reports.is_officer_assigned(report.id, user.id)
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        allowed_transitions: dict[MediationStatus, set[MediationStatus]] = {
            MediationStatus.DIAJUKAN: {
                MediationStatus.DIJADWALKAN,
                MediationStatus.DITOLAK,
                MediationStatus.DIBATALKAN,
            },
            MediationStatus.DIJADWALKAN: {
                MediationStatus.BERLANGSUNG,
                MediationStatus.DIBATALKAN,
                MediationStatus.DITOLAK,
            },
            MediationStatus.BERLANGSUNG: {MediationStatus.SELESAI, MediationStatus.DIBATALKAN},
            MediationStatus.SELESAI: set(),
            MediationStatus.DIBATALKAN: set(),
            MediationStatus.DITOLAK: set(),
        }
        if payload.status == mediation.status:
            # allow updating note only when same status? keep simple: reject
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="Status mediasi sudah sama."
            )
        if payload.status not in allowed_transitions.get(mediation.status, set()):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Transisi status mediasi tidak diizinkan.",
            )
        if (
            payload.status in {MediationStatus.DITOLAK, MediationStatus.DIBATALKAN}
            and not payload.result_note.strip()
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Catatan/alasan wajib diisi.",
            )

        mediation.status = payload.status
        if payload.result_note.strip():
            mediation.result_note = payload.result_note.strip()
        mediation.updated_at = _utcnow()
        if payload.status in {MediationStatus.DIBATALKAN, MediationStatus.DITOLAK}:
            for agreement in self.repo.list_agreements(mediation.id):
                if agreement.status == MediationAgreementStatus.AKTIF:
                    agreement.status = MediationAgreementStatus.DIBATALKAN
                    agreement.updated_at = _utcnow()
        self._audit(actor=user, action="mediation.status.update", entity_id=mediation.id)
        self.session.commit()
        self.session.refresh(mediation)
        return self._to_read(mediation)

    def add_agreement(
        self, mediation_id: UUID, *, payload: MediationAgreementRequest, user: User
    ) -> MediationAgreementRead:
        roles = self._roles(user)
        if not roles.intersection(
            {RoleCode.ADMIN_SIMPUL.value, RoleCode.PETUGAS_SIMPUL.value, RoleCode.SUPER_ADMIN.value}
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        mediation = self.repo.get_mediation_for_update(mediation_id)
        if mediation is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Mediasi tidak ditemukan."
            )
        report = self.repo.get_report(mediation.report_id)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )
        self._assert_report_allows_mediation(report)
        if (
            RoleCode.PETUGAS_SIMPUL.value in roles
            and not roles.intersection({RoleCode.ADMIN_SIMPUL.value, RoleCode.SUPER_ADMIN.value})
            and not self.reports.is_officer_assigned(report.id, user.id)
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        if mediation.status not in {
            MediationStatus.DIJADWALKAN,
            MediationStatus.BERLANGSUNG,
            MediationStatus.SELESAI,
        }:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Kesepakatan hanya dapat dicatat saat mediasi berjalan.",
            )
        agreement = MediationAgreement(
            mediation_id=mediation.id,
            content=payload.content.strip(),
            due_date=payload.due_date,
            status=MediationAgreementStatus.AKTIF,
        )
        self.repo.add(agreement)
        self._audit(actor=user, action="mediation.agreement.create", entity_id=mediation.id)
        self.session.commit()
        self.session.refresh(agreement)
        return MediationAgreementRead.model_validate(agreement)

    def update_agreement_status(
        self,
        mediation_id: UUID,
        agreement_id: UUID,
        *,
        payload: MediationAgreementStatusRequest,
        user: User,
    ) -> MediationAgreementRead:
        roles = self._roles(user)
        if not roles.intersection(
            {RoleCode.ADMIN_SIMPUL.value, RoleCode.PETUGAS_SIMPUL.value, RoleCode.SUPER_ADMIN.value}
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        agreement = self.repo.get_agreement_for_update(agreement_id)
        if agreement is None or agreement.mediation_id != mediation_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Kesepakatan tidak ditemukan."
            )
        mediation = self.repo.get_mediation(agreement.mediation_id)
        if mediation is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Mediasi tidak ditemukan."
            )
        report = self.repo.get_report(mediation.report_id)
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )
        self._assert_report_allows_mediation(report)
        if (
            RoleCode.PETUGAS_SIMPUL.value in roles
            and not roles.intersection({RoleCode.ADMIN_SIMPUL.value, RoleCode.SUPER_ADMIN.value})
            and not self.reports.is_officer_assigned(report.id, user.id)
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

        agreement.status = payload.status
        agreement.updated_at = _utcnow()
        self._audit(actor=user, action="mediation.agreement.status.update", entity_id=mediation.id)
        self.session.commit()
        self.session.refresh(agreement)
        return MediationAgreementRead.model_validate(agreement)

    def list_due_agreements(
        self, *, user: User, overdue_only: bool = True
    ) -> list[MediationAgreementRead]:
        roles = self._roles(user)
        if not roles.intersection(
            {
                RoleCode.ADMIN_SIMPUL.value,
                RoleCode.PETUGAS_SIMPUL.value,
                RoleCode.SUPER_ADMIN.value,
                RoleCode.AUDITOR.value,
            }
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        # simple scan; small scale
        from sqlalchemy import select

        from app.modules.simpul.models import MediationAgreement as MA

        stmt = select(MA).order_by(MA.due_date.asc(), MA.created_at.asc())
        items = list(self.session.scalars(stmt))
        today = _utcnow().date()
        out: list[MediationAgreementRead] = []
        for item in items:
            if overdue_only:
                if not (item.status == MediationAgreementStatus.AKTIF and item.due_date < today):
                    continue
            mediation = self.repo.get_mediation(item.mediation_id)
            if mediation is None:
                continue
            report = self.repo.get_report(mediation.report_id)
            if (
                report is None
                or report.category.is_sensitive
                or not report.category.allow_mediation
            ):
                continue
            if (
                RoleCode.PETUGAS_SIMPUL.value in roles
                and not roles.intersection(
                    {
                        RoleCode.ADMIN_SIMPUL.value,
                        RoleCode.SUPER_ADMIN.value,
                        RoleCode.AUDITOR.value,
                    }
                )
                and not self.reports.is_officer_assigned(report.id, user.id)
            ):
                continue
            out.append(MediationAgreementRead.model_validate(item))
        return out
