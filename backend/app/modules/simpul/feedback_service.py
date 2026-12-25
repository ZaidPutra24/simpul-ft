from __future__ import annotations

from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modules.auth.models import User
from app.modules.simpul.enums import ReportStatus
from app.modules.simpul.models import Feedback
from app.modules.simpul.report_service import ReportService
from app.modules.simpul.schema import FeedbackCreateRequest, FeedbackRead


class FeedbackService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.report_service = ReportService(session)

    def create_report_feedback(
        self,
        ticket_no: str,
        *,
        payload: FeedbackCreateRequest,
        access_pin: str | None,
        user: User | None,
        track_session_token: str | None,
    ) -> FeedbackRead:
        report = self.report_service.repository.get_report_by_ticket(ticket_no.strip().upper())
        if report is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan."
            )

        # authorize: ticket+PIN or owner/track session
        authorized = False
        actor_user_id: UUID | None = None
        if access_pin and self.report_service.verify_pin(report, access_pin):
            authorized = True
            actor_user_id = report.reporter_id if report.reporter_id else None
        else:
            try:
                resolved = self.report_service._resolve_reporter_access(
                    ticket_no, user=user, track_session_token=track_session_token
                )
                authorized = resolved.id == report.id
                actor_user_id = user.id if user is not None else report.reporter_id
            except HTTPException:
                authorized = False

        if not authorized:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Tiket atau PIN tidak valid.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if report.status != ReportStatus.SELESAI:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Penilaian hanya dapat diberikan setelah laporan selesai.",
            )

        existing = self.session.scalar(select(Feedback.id).where(Feedback.report_id == report.id))
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Penilaian untuk laporan ini sudah ada.",
            )

        feedback = Feedback(
            service="simpul_report",
            report_id=report.id,
            user_id=actor_user_id,
            rating=payload.rating,
            comment=payload.comment.strip() if payload.comment else None,
        )
        self.session.add(feedback)
        try:
            self.session.commit()
        except IntegrityError:
            self.session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Penilaian untuk laporan ini sudah ada.",
            ) from None
        self.session.refresh(feedback)
        return FeedbackRead.model_validate(feedback)
