from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.modules.simpul.enums import (
    AspirationStatus,
    IdentityMode,
    MediationAgreementStatus,
    MediationStatus,
    ReportStatus,
)


class ModuleStatus(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={"examples": [{"module": "SIMPUL FT", "status": "fondasi"}]}
    )

    module: str
    status: str


class ReportCategoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    name: str
    is_sensitive: bool
    allow_anonymous: bool
    allow_mediation: bool


class ReportCreated(BaseModel):
    ticket_no: str
    access_pin: str
    identity_mode: IdentityMode
    status: ReportStatus
    created_at: datetime

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "ticket_no": "SFT-7F3A9C12E4B056D8",
                    "access_pin": "482913",
                    "identity_mode": "ANONIM",
                    "status": "diajukan",
                    "created_at": "2026-12-23T08:00:00Z",
                }
            ]
        }
    )


class TrackRequest(BaseModel):
    ticket_no: str = Field(min_length=1, max_length=50)
    access_pin: str = Field(min_length=4, max_length=16)


class ReportTrackRead(BaseModel):
    ticket_no: str
    category_code: str
    category_name: str
    identity_mode: IdentityMode
    status: ReportStatus
    urgency: str
    description: str
    location: str
    incident_at: datetime
    related_party: str
    contact_pref: str
    created_at: datetime
    evidence_file_ids: list[UUID]
    track_session_token: str
    track_session_expires_in: int


class ReportSummaryRead(BaseModel):
    ticket_no: str
    category_code: str
    category_name: str
    identity_mode: IdentityMode
    status: ReportStatus
    urgency: str
    created_at: datetime
    updated_at: datetime


class TimelineItemRead(BaseModel):
    kind: str
    at: datetime
    status: ReportStatus | None = None
    from_status: ReportStatus | None = None
    to_status: ReportStatus | None = None
    message: str | None = None
    sender_type: str | None = None
    is_self: bool | None = None


class ReportMessageRead(BaseModel):
    id: UUID
    sender_type: str
    body: str
    created_at: datetime
    is_self: bool = False


class ReportDetailRead(BaseModel):
    ticket_no: str
    category_code: str
    category_name: str
    identity_mode: IdentityMode
    status: ReportStatus
    urgency: str
    description: str
    location: str
    incident_at: datetime
    related_party: str
    contact_pref: str
    created_at: datetime
    updated_at: datetime
    evidence_file_ids: list[UUID]
    timeline: list[TimelineItemRead]
    messages: list[ReportMessageRead]


class MessageCreateRequest(BaseModel):
    body: str = Field(min_length=1, max_length=5000)


class CancelResponse(BaseModel):
    ticket_no: str
    status: ReportStatus
    message: str


class EvidenceRead(BaseModel):
    file_id: UUID
    original_name: str
    mime_type: str
    size: int


class ReportQueueItemRead(BaseModel):
    id: UUID
    ticket_no: str
    category_code: str
    category_name: str
    is_sensitive: bool
    identity_mode: IdentityMode
    status: ReportStatus
    urgency: str
    incident_at: datetime
    created_at: datetime
    updated_at: datetime
    assigned_officer_id: UUID | None = None
    reporter_name: str | None = None
    location: str = ""


class ReportStaffDetailRead(BaseModel):
    ticket_no: str
    category_code: str
    category_name: str
    is_sensitive: bool
    identity_mode: IdentityMode
    status: ReportStatus
    urgency: str
    description: str
    location: str
    incident_at: datetime
    related_party: str
    contact_pref: str
    created_at: datetime
    updated_at: datetime
    first_response_at: datetime | None
    closed_at: datetime | None
    reporter_id: UUID | None
    reporter_name: str | None = None
    reported_user_id: UUID | None
    assigned_officer_id: UUID | None
    evidence_file_ids: list[UUID]
    timeline: list[TimelineItemRead] = Field(default_factory=list)
    messages: list[ReportMessageRead] = Field(default_factory=list)


class StaffOfficerRead(BaseModel):
    id: UUID
    name: str
    nim_nip: str
    role_codes: list[str]


class StatusUpdateRequest(BaseModel):
    to_status: ReportStatus
    note: str = Field(default="", max_length=2000)
    reported_user_id: UUID | None = None


class AssignmentRequest(BaseModel):
    officer_id: UUID
    note: str = Field(default="", max_length=2000)


class AssignmentRead(BaseModel):
    report_id: UUID
    officer_id: UUID
    assigned_by: UUID
    assigned_at: datetime


class MediationRequestCreate(BaseModel):
    scheduled_at: datetime | None = None
    place: str = Field(default="", max_length=500)
    note: str = Field(default="", max_length=2000)


class MediationScheduleRequest(BaseModel):
    mediator_id: UUID
    scheduled_at: datetime
    place: str = Field(min_length=1, max_length=500)
    note: str = Field(default="", max_length=2000)


class MediationResultRequest(BaseModel):
    status: MediationStatus
    result_note: str = Field(default="", max_length=4000)


class MediationAgreementRequest(BaseModel):
    content: str = Field(min_length=1, max_length=4000)
    due_date: date


class MediationAgreementStatusRequest(BaseModel):
    status: MediationAgreementStatus


class MediationAgreementRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    mediation_id: UUID
    content: str
    due_date: date
    status: MediationAgreementStatus
    created_at: datetime
    updated_at: datetime


class MediationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    report_id: UUID
    ticket_no: str
    mediator_id: UUID | None
    scheduled_at: datetime | None
    place: str
    status: MediationStatus
    result_note: str
    created_at: datetime
    updated_at: datetime
    agreements: list[MediationAgreementRead] = Field(default_factory=list)


class AspirationCreateRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=1, max_length=4000)


class AspirationResponseRequest(BaseModel):
    status: AspirationStatus
    response: str = Field(default="", max_length=4000)


class AspirationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    topic: str
    content: str
    status: AspirationStatus
    response: str | None
    created_at: datetime
    updated_at: datetime


class FeedbackCreateRequest(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=2000)


class FeedbackRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    service: str
    report_id: UUID | None
    rating: int
    comment: str | None
    created_at: datetime


class ContentPageRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    title: str
    body: str
    updated_by: UUID | None
    updated_at: datetime


class ContentPageUpdateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=10000)
