from uuid import UUID

from pydantic import BaseModel, ConfigDict


class ErrorDetail(BaseModel):
    field: str
    message: str


class ErrorPayload(BaseModel):
    code: str
    message: str
    request_id: UUID
    details: list[ErrorDetail] | None = None


class ErrorResponse(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "error": {
                        "code": "http_503",
                        "message": "Permintaan gagal diproses.",
                        "request_id": "01234567-89ab-cdef-0123-456789abcdef",
                    }
                }
            ]
        }
    )

    error: ErrorPayload
