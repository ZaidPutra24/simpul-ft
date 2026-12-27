from datetime import datetime
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.authorization import get_current_user
from app.core.schemas import ErrorResponse
from app.db.session import get_db
from app.modules.auth.models import User
from app.modules.auth.repository import UserRepository
from app.modules.auth.service import decode_access_token
from app.modules.files.security import EvidenceError, read_evidence_file
from app.modules.simpul.aspiration_service import AspirationService
from app.modules.simpul.content_service import ContentService
from app.modules.simpul.dashboard_service import DashboardService
from app.modules.simpul.enums import IdentityMode
from app.modules.simpul.feedback_service import FeedbackService
from app.modules.simpul.mediation_service import MediationService
from app.modules.simpul.report_service import ReportService
from app.modules.simpul.schema import (
    AspirationCreateRequest,
    AspirationRead,
    AspirationResponseRequest,
    AssignmentRead,
    AssignmentRequest,
    CancelResponse,
    ContentPageRead,
    ContentPageUpdateRequest,
    FeedbackCreateRequest,
    FeedbackRead,
    MediationAgreementRead,
    MediationAgreementRequest,
    MediationAgreementStatusRequest,
    MediationRead,
    MediationRequestCreate,
    MediationResultRequest,
    MediationScheduleRequest,
    MessageCreateRequest,
    ModuleStatus,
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
    TrackRequest,
)
from app.modules.simpul.service import SimpulService

router = APIRouter()
status_service = SimpulService()
_BEARER = HTTPBearer(auto_error=False)


def _client_ip(request: Request) -> str:
    return request.client.host if request.client is not None else "unknown"


def optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_BEARER),
    session=Depends(get_db),
) -> User | None:
    if credentials is None:
        return None
    if credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autentikasi diperlukan.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        user_id = decode_access_token(credentials.credentials)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token akses tidak valid.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None
    user = UserRepository(session).get_by_id(user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autentikasi diperlukan.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


@router.get(
    "/status",
    response_model=ModuleStatus,
    responses={500: {"model": ErrorResponse, "description": "Kesalahan internal."}},
    tags=["SIMPUL"],
    summary="Status modul SIMPUL",
)
def get_status() -> ModuleStatus:
    return status_service.status()


@router.get(
    "/report-categories",
    response_model=list[ReportCategoryRead],
    summary="Daftar kategori dan aturannya",
    tags=["SIMPUL"],
)
def list_report_categories(session=Depends(get_db)) -> list[ReportCategoryRead]:
    return ReportService(session).list_categories()


@router.post(
    "/reports",
    response_model=ReportCreated,
    status_code=status.HTTP_201_CREATED,
    summary="Buat laporan (TERBUKA, RAHASIA, ANONIM)",
    tags=["SIMPUL"],
)
async def create_report(
    request: Request,
    category_code: str = Form(...),
    identity_mode: IdentityMode = Form(...),
    description: str = Form(...),
    location: str = Form(...),
    incident_at: datetime = Form(...),
    related_party: str = Form(default=""),
    contact_pref: str = Form(...),
    urgency: str = Form(default="normal"),
    evidence: list[UploadFile] = File(default=[]),
    user: User | None = Depends(optional_current_user),
    session=Depends(get_db),
) -> ReportCreated:
    uploads: list[tuple[str, bytes]] = []
    for upload in evidence:
        content = await upload.read()
        uploads.append((upload.filename or "bukti", content))
    return ReportService(session).create_report(
        category_code=category_code,
        identity_mode=identity_mode,
        description=description,
        location=location,
        incident_at=incident_at,
        related_party=related_party,
        contact_pref=contact_pref,
        urgency=urgency,
        evidence=uploads,
        user=user,
        client_ip=_client_ip(request),
    )


@router.post(
    "/reports/track",
    response_model=ReportTrackRead,
    summary="Lacak tiket dengan PIN",
    tags=["SIMPUL"],
)
def track_report(
    request: Request,
    payload: TrackRequest,
    session=Depends(get_db),
) -> ReportTrackRead:
    return ReportService(session).track_report(
        payload.ticket_no, payload.access_pin, _client_ip(request)
    )


@router.get(
    "/reports/mine",
    response_model=list[ReportSummaryRead],
    summary="Daftar laporan milik akun login",
    tags=["SIMPUL"],
)
def list_my_reports(
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> list[ReportSummaryRead]:
    return ReportService(session).list_my_reports(user)


@router.get(
    "/reports/{ticket_no}",
    response_model=ReportDetailRead,
    summary="Detail laporan untuk pelapor (owner atau sesi pelacakan)",
    tags=["SIMPUL"],
)
def get_report_detail(
    ticket_no: str,
    track_session_token: str | None = Header(default=None, alias="X-Track-Token"),
    user: User | None = Depends(optional_current_user),
    session=Depends(get_db),
) -> ReportDetailRead:
    return ReportService(session).get_report_detail(
        ticket_no, user=user, track_session_token=track_session_token
    )


@router.post(
    "/reports/{ticket_no}/messages",
    response_model=ReportMessageRead,
    summary="Kirim pesan pelapor",
    tags=["SIMPUL"],
)
def add_report_message(
    ticket_no: str,
    payload: MessageCreateRequest,
    track_session_token: str | None = Header(default=None, alias="X-Track-Token"),
    user: User | None = Depends(optional_current_user),
    session=Depends(get_db),
) -> ReportMessageRead:
    return ReportService(session).add_reporter_message(
        ticket_no,
        payload=payload,
        user=user,
        track_session_token=track_session_token,
    )


@router.post(
    "/reports/{ticket_no}/evidence",
    summary="Tambah bukti pelapor",
    tags=["SIMPUL"],
)
async def add_report_evidence(
    ticket_no: str,
    evidence: list[UploadFile] = File(default=[]),
    track_session_token: str | None = Header(default=None, alias="X-Track-Token"),
    user: User | None = Depends(optional_current_user),
    session=Depends(get_db),
) -> dict[str, object]:
    uploads: list[tuple[str, bytes]] = []
    for upload in evidence:
        uploads.append((upload.filename or "bukti", await upload.read()))
    file_ids = ReportService(session).add_reporter_evidence(
        ticket_no,
        evidence=uploads,
        user=user,
        track_session_token=track_session_token,
    )
    return {"file_ids": [str(file_id) for file_id in file_ids]}


@router.post(
    "/reports/{ticket_no}/cancel",
    response_model=CancelResponse,
    summary="Batalkan laporan (hanya status diajukan)",
    tags=["SIMPUL"],
)
def cancel_report(
    ticket_no: str,
    track_session_token: str | None = Header(default=None, alias="X-Track-Token"),
    user: User | None = Depends(optional_current_user),
    session=Depends(get_db),
) -> CancelResponse:
    return ReportService(session).cancel_report(
        ticket_no, user=user, track_session_token=track_session_token
    )


@router.get(
    "/reports/{ticket_no}/evidence/{file_id}",
    summary="Unduh bukti laporan",
    tags=["SIMPUL"],
)
def download_evidence(
    ticket_no: str,
    file_id: UUID,
    request: Request,
    access_pin: str | None = Header(default=None, alias="X-Report-PIN"),
    user: User | None = Depends(optional_current_user),
    session=Depends(get_db),
) -> Response:
    service = ReportService(session)
    report = service.repository.get_report_by_ticket(ticket_no.strip().upper())
    if report is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Laporan tidak ditemukan.",
        )
    service.authorize_evidence_access(report, user=user, access_pin=access_pin)
    stored_file = service.get_evidence(report, file_id)
    try:
        content = read_evidence_file(stored_file.storage_key)
    except EvidenceError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Berkas bukti tidak ditemukan.",
        ) from None
    service.record_evidence_access(report, user)
    safe_name = stored_file.original_name.replace("\r", "").replace("\n", "").replace('"', "_")
    return Response(
        content=content,
        media_type=stored_file.mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


@router.get(
    "/staff/officers",
    response_model=list[StaffOfficerRead],
    summary="Daftar petugas aktif untuk penugasan laporan",
    tags=["SIMPUL Staff"],
)
def list_staff_officers(
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> list[StaffOfficerRead]:
    return ReportService(session).list_officers(user=user)


@router.get(
    "/staff/reports",
    response_model=list[ReportQueueItemRead],
    summary="Antrean laporan petugas",
    tags=["SIMPUL Staff"],
)
def list_staff_reports(
    status: str | None = None,
    category_code: str | None = None,
    urgency: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    offset: int = 0,
    limit: int = 50,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> list[ReportQueueItemRead]:
    if limit < 1 or limit > 200 or offset < 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Parameter paginasi tidak valid.",
        )
    return ReportService(session).list_queue(
        user=user,
        status_filter=status,
        category_code=category_code,
        urgency=urgency,
        date_from=date_from,
        date_to=date_to,
        offset=offset,
        limit=limit,
    )


@router.get(
    "/staff/reports/{report_id}",
    response_model=ReportStaffDetailRead,
    summary="Detail laporan petugas",
    tags=["SIMPUL Staff"],
)
def get_staff_report_detail(
    report_id: UUID,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> ReportStaffDetailRead:
    return ReportService(session).get_staff_report_detail(report_id, user=user)


@router.patch(
    "/staff/reports/{report_id}/status",
    response_model=ReportStaffDetailRead,
    summary="Ubah status laporan",
    tags=["SIMPUL Staff"],
)
def update_report_status(
    report_id: UUID,
    payload: StatusUpdateRequest,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> ReportStaffDetailRead:
    return ReportService(session).update_status(report_id, payload=payload, user=user)


@router.patch(
    "/staff/reports/{report_id}/category",
    response_model=ReportStaffDetailRead,
    summary="Ubah kategori laporan (membatalkan mediasi bila menjadi sensitif)",
    tags=["SIMPUL Staff"],
)
def change_report_category(
    report_id: UUID,
    category_code: str = Query(...),
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> ReportStaffDetailRead:
    _cancelled, detail = ReportService(session).change_report_category(
        report_id, category_code=category_code, user=user
    )
    return detail


@router.post(
    "/staff/reports/{report_id}/messages",
    response_model=ReportMessageRead,
    summary="Kirim pesan petugas ke pelapor",
    tags=["SIMPUL Staff"],
)
def add_staff_report_message(
    report_id: UUID,
    payload: MessageCreateRequest,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> ReportMessageRead:
    return ReportService(session).add_staff_message(report_id, payload=payload, user=user)


@router.post(
    "/staff/reports/{report_id}/assignments",
    response_model=AssignmentRead,
    summary="Tugaskan petugas",
    tags=["SIMPUL Staff"],
)
def assign_report_officer(
    report_id: UUID,
    payload: AssignmentRequest,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> AssignmentRead:
    return ReportService(session).assign_officer(report_id, payload=payload, user=user)


@router.post(
    "/reports/{ticket_no}/mediation",
    response_model=MediationRead,
    summary="Ajukan mediasi untuk laporan",
    tags=["SIMPUL Mediasi"],
)
def request_mediation(
    ticket_no: str,
    payload: MediationRequestCreate,
    track_session_token: str | None = Header(default=None, alias="X-Track-Token"),
    user: User | None = Depends(optional_current_user),
    session=Depends(get_db),
) -> MediationRead:
    return MediationService(session).request_mediation(
        ticket_no, payload=payload, user=user, track_session_token=track_session_token
    )


@router.get(
    "/mediations",
    response_model=list[MediationRead],
    summary="Daftar mediasi",
    tags=["SIMPUL Mediasi"],
)
def list_mediations(
    status: str | None = None,
    offset: int = 0,
    limit: int = 50,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> list[MediationRead]:
    if limit < 1 or limit > 200 or offset < 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Parameter paginasi tidak valid.",
        )
    return MediationService(session).list_mediations(
        user=user, status_filter=status, offset=offset, limit=limit
    )


@router.get(
    "/mediations/agreements/monitoring",
    response_model=list[MediationAgreementRead],
    summary="Monitoring tenggat kesepakatan mediasi",
    tags=["SIMPUL Mediasi"],
)
def list_mediation_agreement_monitoring(
    overdue_only: bool = True,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> list[MediationAgreementRead]:
    return MediationService(session).list_due_agreements(user=user, overdue_only=overdue_only)


@router.get(
    "/mediations/{mediation_id}",
    response_model=MediationRead,
    summary="Detail mediasi",
    tags=["SIMPUL Mediasi"],
)
def get_mediation(
    mediation_id: UUID,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> MediationRead:
    return MediationService(session).get_mediation(mediation_id, user=user)


@router.patch(
    "/mediations/{mediation_id}/schedule",
    response_model=MediationRead,
    summary="Jadwalkan mediasi dan tunjuk mediator",
    tags=["SIMPUL Mediasi"],
)
def schedule_mediation(
    mediation_id: UUID,
    payload: MediationScheduleRequest,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> MediationRead:
    return MediationService(session).schedule_mediation(mediation_id, payload=payload, user=user)


@router.patch(
    "/mediations/{mediation_id}/result",
    response_model=MediationRead,
    summary="Perbarui hasil/status mediasi",
    tags=["SIMPUL Mediasi"],
)
def update_mediation_result(
    mediation_id: UUID,
    payload: MediationResultRequest,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> MediationRead:
    return MediationService(session).update_result(mediation_id, payload=payload, user=user)


@router.post(
    "/mediations/{mediation_id}/agreements",
    response_model=MediationAgreementRead,
    summary="Catat kesepakatan mediasi",
    tags=["SIMPUL Mediasi"],
)
def create_mediation_agreement(
    mediation_id: UUID,
    payload: MediationAgreementRequest,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> MediationAgreementRead:
    return MediationService(session).add_agreement(mediation_id, payload=payload, user=user)


@router.patch(
    "/mediations/{mediation_id}/agreements/{agreement_id}",
    response_model=MediationAgreementRead,
    summary="Perbarui status kesepakatan mediasi",
    tags=["SIMPUL Mediasi"],
)
def update_mediation_agreement_status(
    mediation_id: UUID,
    agreement_id: UUID,
    payload: MediationAgreementStatusRequest,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> MediationAgreementRead:
    return MediationService(session).update_agreement_status(
        mediation_id, agreement_id, payload=payload, user=user
    )


@router.post(
    "/aspirations",
    response_model=AspirationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Kirim aspirasi",
    tags=["SIMPUL Aspirasi"],
)
def create_aspiration(
    payload: AspirationCreateRequest,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> AspirationRead:
    return AspirationService(session).create(user=user, payload=payload)


@router.get(
    "/aspirations/mine",
    response_model=list[AspirationRead],
    summary="Daftar aspirasi saya",
    tags=["SIMPUL Aspirasi"],
)
def list_my_aspirations(
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> list[AspirationRead]:
    return AspirationService(session).list_mine(user=user)


@router.get(
    "/staff/aspirations",
    response_model=list[AspirationRead],
    summary="Daftar aspirasi (petugas)",
    tags=["SIMPUL Aspirasi"],
)
def list_staff_aspirations(
    status: str | None = None,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> list[AspirationRead]:
    return AspirationService(session).list_staff(user=user, status_filter=status)


@router.patch(
    "/staff/aspirations/{aspiration_id}",
    response_model=AspirationRead,
    summary="Tanggapi aspirasi",
    tags=["SIMPUL Aspirasi"],
)
def respond_aspiration(
    aspiration_id: UUID,
    payload: AspirationResponseRequest,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> AspirationRead:
    return AspirationService(session).respond(aspiration_id, user=user, payload=payload)


@router.post(
    "/reports/{ticket_no}/feedback",
    response_model=FeedbackRead,
    status_code=status.HTTP_201_CREATED,
    summary="Beri penilaian laporan selesai",
    tags=["SIMPUL"],
)
def create_report_feedback(
    ticket_no: str,
    payload: FeedbackCreateRequest,
    access_pin: str | None = Header(default=None, alias="X-Report-PIN"),
    track_session_token: str | None = Header(default=None, alias="X-Track-Token"),
    user: User | None = Depends(optional_current_user),
    session=Depends(get_db),
) -> FeedbackRead:
    return FeedbackService(session).create_report_feedback(
        ticket_no,
        payload=payload,
        access_pin=access_pin,
        user=user,
        track_session_token=track_session_token,
    )


@router.get(
    "/dashboard",
    summary="Dashboard agregat SIMPUL",
    tags=["SIMPUL Dashboard"],
)
def get_dashboard(
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> dict:
    return DashboardService(session).build(user=user)


@router.get(
    "/dashboard/export.csv",
    summary="Ekspor dashboard CSV",
    tags=["SIMPUL Dashboard"],
)
def export_dashboard_csv(
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> Response:
    service = DashboardService(session)
    data = service.build(user=user)
    csv = service.to_csv(data)
    return Response(
        content=csv,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="simpul-dashboard.csv"'},
    )


@router.get(
    "/content",
    response_model=list[ContentPageRead],
    summary="Konten panduan, hak korban, prosedur, dan kontak pendampingan",
    tags=["SIMPUL Konten"],
)
def list_content(session=Depends(get_db)) -> list[ContentPageRead]:
    return [ContentPageRead.model_validate(p) for p in ContentService(session).list_pages()]


@router.get(
    "/content/{code}",
    response_model=ContentPageRead,
    summary="Detail konten",
    tags=["SIMPUL Konten"],
)
def get_content(code: str, session=Depends(get_db)) -> ContentPageRead:
    return ContentPageRead.model_validate(ContentService(session).get_page(code))


@router.put(
    "/staff/content/{code}",
    response_model=ContentPageRead,
    summary="Ubah konten (admin)",
    tags=["SIMPUL Konten"],
)
def update_content(
    code: str,
    payload: ContentPageUpdateRequest,
    user: User = Depends(get_current_user),
    session=Depends(get_db),
) -> ContentPageRead:
    return ContentPageRead.model_validate(
        ContentService(session).update_page(code, title=payload.title, body=payload.body, user=user)
    )
