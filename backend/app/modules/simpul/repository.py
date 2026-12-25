from __future__ import annotations

from datetime import datetime
from uuid import UUID

from sqlalchemy import and_, select
from sqlalchemy.orm import Session, selectinload

from app.modules.files.models import StoredFile
from app.modules.simpul.models import (
    Mediation,
    MediationAgreement,
    Report,
    ReportAssignment,
    ReportAttachment,
    ReportCategory,
    ReportMessage,
    ReportStatusHistory,
)


class SimpulRepository:
    """Data access for SIMPUL report submission and tracking."""

    def __init__(self, session: Session) -> None:
        self.session = session

    def list_categories(self) -> list[ReportCategory]:
        return list(self.session.scalars(select(ReportCategory).order_by(ReportCategory.name)))

    def get_category_by_code(self, code: str) -> ReportCategory | None:
        return self.session.scalar(select(ReportCategory).where(ReportCategory.code == code))

    def get_report_by_ticket(self, ticket_no: str) -> Report | None:
        statement = (
            select(Report)
            .options(
                selectinload(Report.category),
                selectinload(Report.attachments),
            )
            .where(Report.ticket_no == ticket_no)
        )
        return self.session.scalar(statement)

    def get_report_by_id(self, report_id: UUID) -> Report | None:
        statement = (
            select(Report)
            .options(
                selectinload(Report.category),
                selectinload(Report.attachments),
            )
            .where(Report.id == report_id)
        )
        return self.session.scalar(statement)

    def get_report_by_ticket_for_update(self, ticket_no: str) -> Report | None:
        statement = (
            select(Report)
            .options(
                selectinload(Report.category),
                selectinload(Report.attachments),
            )
            .where(Report.ticket_no == ticket_no)
            .with_for_update()
        )
        return self.session.scalar(statement)

    def get_report_by_id_for_update(self, report_id: UUID) -> Report | None:
        statement = (
            select(Report)
            .options(
                selectinload(Report.category),
                selectinload(Report.attachments),
            )
            .where(Report.id == report_id)
            .with_for_update()
        )
        return self.session.scalar(statement)

    def list_reports_by_reporter(self, reporter_id: UUID) -> list[Report]:
        statement = (
            select(Report)
            .options(selectinload(Report.category))
            .where(Report.reporter_id == reporter_id)
            .order_by(Report.created_at.desc(), Report.id.desc())
        )
        return list(self.session.scalars(statement))

    def list_reports_for_queue(
        self,
        *,
        status: str | None,
        category_code: str | None,
        urgency: str | None,
        date_from: datetime | None,
        date_to: datetime | None,
        exclude_sensitive: bool,
        officer_id: UUID | None,
        offset: int,
        limit: int,
    ) -> list[Report]:
        statement = select(Report).options(selectinload(Report.category))
        conditions = []
        if status:
            conditions.append(Report.status == status)
        if urgency:
            conditions.append(Report.urgency == urgency)
        if date_from:
            conditions.append(Report.created_at >= date_from)
        if date_to:
            conditions.append(Report.created_at <= date_to)
        if category_code:
            statement = statement.join(ReportCategory, Report.category_id == ReportCategory.id)
            conditions.append(ReportCategory.code == category_code)
        if exclude_sensitive:
            if category_code is None:
                statement = statement.join(ReportCategory, Report.category_id == ReportCategory.id)
            conditions.append(ReportCategory.is_sensitive.is_(False))
        if officer_id is not None:
            statement = statement.join(
                ReportAssignment,
                and_(
                    ReportAssignment.report_id == Report.id,
                    ReportAssignment.officer_id == officer_id,
                    ReportAssignment.ended_at.is_(None),
                ),
            )
        if conditions:
            statement = statement.where(*conditions)
        statement = (
            statement.order_by(Report.created_at.desc(), Report.id.desc())
            .offset(offset)
            .limit(limit)
        )
        return list(self.session.scalars(statement))

    def list_status_history(self, report_id: UUID) -> list[ReportStatusHistory]:
        statement = (
            select(ReportStatusHistory)
            .where(ReportStatusHistory.report_id == report_id)
            .order_by(ReportStatusHistory.created_at.asc(), ReportStatusHistory.id.asc())
        )
        return list(self.session.scalars(statement))

    def list_messages(self, report_id: UUID, *, include_internal: bool) -> list[ReportMessage]:
        statement = select(ReportMessage).where(ReportMessage.report_id == report_id)
        if not include_internal:
            statement = statement.where(ReportMessage.is_internal.is_(False))
        statement = statement.order_by(ReportMessage.created_at.asc(), ReportMessage.id.asc())
        return list(self.session.scalars(statement))

    def add_status_history(self, entry: ReportStatusHistory) -> None:
        self.session.add(entry)

    def add_message(self, message: ReportMessage) -> None:
        self.session.add(message)

    def get_file(self, file_id: UUID) -> StoredFile | None:
        return self.session.get(StoredFile, file_id)

    def is_officer_assigned(self, report_id: UUID, officer_id: UUID) -> bool:
        statement = (
            select(ReportAssignment.id)
            .where(
                ReportAssignment.report_id == report_id,
                ReportAssignment.officer_id == officer_id,
                ReportAssignment.ended_at.is_(None),
            )
            .limit(1)
        )
        return self.session.scalar(statement) is not None

    def get_active_assignment(self, report_id: UUID) -> ReportAssignment | None:
        statement = (
            select(ReportAssignment)
            .where(
                ReportAssignment.report_id == report_id,
                ReportAssignment.ended_at.is_(None),
            )
            .order_by(ReportAssignment.assigned_at.desc(), ReportAssignment.id.desc())
            .limit(1)
        )
        return self.session.scalar(statement)

    def add_assignment(self, assignment: ReportAssignment) -> None:
        self.session.add(assignment)

    def has_attachment(self, report_id: UUID, file_id: UUID) -> bool:
        statement = (
            select(ReportAttachment.id)
            .where(
                ReportAttachment.report_id == report_id,
                ReportAttachment.file_id == file_id,
            )
            .limit(1)
        )
        return self.session.scalar(statement) is not None

    def link_attachment(self, report_id: UUID, file_id: UUID) -> None:
        self.session.add(ReportAttachment(report_id=report_id, file_id=file_id))

    def list_active_officer_ids(self, report_id: UUID) -> list[UUID]:
        stmt = select(ReportAssignment.officer_id).where(
            ReportAssignment.report_id == report_id,
            ReportAssignment.ended_at.is_(None),
        )
        return list(self.session.scalars(stmt))


class MediationRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def get_report(self, report_id: UUID) -> Report | None:
        return self.session.scalar(
            select(Report).options(selectinload(Report.category)).where(Report.id == report_id)
        )

    def get_report_by_ticket(self, ticket_no: str) -> Report | None:
        return self.session.scalar(
            select(Report)
            .options(selectinload(Report.category), selectinload(Report.attachments))
            .where(Report.ticket_no == ticket_no)
        )

    def get_mediation(self, mediation_id: UUID) -> Mediation | None:
        return self.session.get(Mediation, mediation_id)

    def get_mediation_for_update(self, mediation_id: UUID) -> Mediation | None:
        return self.session.scalar(
            select(Mediation).where(Mediation.id == mediation_id).with_for_update()
        )

    def list_mediations(self, *, status: str | None, offset: int, limit: int) -> list[Mediation]:
        stmt = select(Mediation).order_by(Mediation.created_at.desc(), Mediation.id.desc())
        if status:
            stmt = stmt.where(Mediation.status == status)
        return list(self.session.scalars(stmt.offset(offset).limit(limit)))

    def list_agreements(self, mediation_id: UUID) -> list[MediationAgreement]:
        stmt = (
            select(MediationAgreement)
            .where(MediationAgreement.mediation_id == mediation_id)
            .order_by(MediationAgreement.created_at.asc())
        )
        return list(self.session.scalars(stmt))

    def get_agreement(self, agreement_id: UUID) -> MediationAgreement | None:
        return self.session.get(MediationAgreement, agreement_id)

    def get_agreement_for_update(self, agreement_id: UUID) -> MediationAgreement | None:
        return self.session.scalar(
            select(MediationAgreement)
            .where(MediationAgreement.id == agreement_id)
            .with_for_update()
        )

    def list_active_mediations_for_report(self, report_id: UUID) -> list[Mediation]:
        stmt = select(Mediation).where(
            Mediation.report_id == report_id,
            Mediation.status.in_(["diajukan", "dijadwalkan", "berlangsung"]),
        )
        return list(self.session.scalars(stmt))

    def add(self, obj: object) -> None:
        self.session.add(obj)
