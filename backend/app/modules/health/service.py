from fastapi import HTTPException, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.modules.health.repository import HealthRepository
from app.modules.health.schema import HealthResponse


class HealthService:
    def __init__(self, repository: HealthRepository | None = None) -> None:
        self.repository = repository or HealthRepository()

    def status(self, session: Session) -> HealthResponse:
        try:
            self.repository.database_is_available(session)
        except SQLAlchemyError:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Layanan sementara tidak tersedia.",
            ) from None
        return HealthResponse(status="ok", database="ok")
