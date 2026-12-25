from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.schemas import ErrorResponse
from app.db.session import get_db
from app.modules.health.schema import HealthResponse
from app.modules.health.service import HealthService

router = APIRouter(tags=["health"])
service = HealthService()
DatabaseSession = Annotated[Session, Depends(get_db)]


@router.get(
    "/health",
    response_model=HealthResponse,
    responses={
        500: {"model": ErrorResponse, "description": "Kesalahan internal."},
        503: {"model": ErrorResponse, "description": "Database tidak tersedia."},
    },
    tags=["health"],
    summary="Status kesehatan layanan dan database",
)
def get_health(session: DatabaseSession) -> HealthResponse:
    return service.status(session)
