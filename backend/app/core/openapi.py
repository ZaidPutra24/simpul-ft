from __future__ import annotations

from typing import Any

from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi

from app.core.errors import HTTP_ERROR_MESSAGES

TAGS_METADATA = [
    {"name": "health", "description": "Status kesehatan layanan dan koneksi database."},
    {
        "name": "Autentikasi",
        "description": "Login, rotasi refresh token (cookie/CSRF), logout, dan identitas aktif.",
    },
    {"name": "Pengguna", "description": "Manajemen akun dan impor mahasiswa (Super Admin)."},
    {
        "name": "SIMPUL",
        "description": "Pelaporan, pelacakan, pesan, bukti, penilaian, dan pembatalan.",
    },
    {
        "name": "SIMPUL Staff",
        "description": "Antrean, verifikasi, penugasan, dan tindak lanjut laporan.",
    },
    {
        "name": "SIMPUL Mediasi",
        "description": "Permohonan, jadwal, hasil, kesepakatan, dan monitoring mediasi.",
    },
    {"name": "SIMPUL Aspirasi", "description": "Aspirasi non-pengaduan dan tanggapan petugas."},
    {
        "name": "SIMPUL Dashboard",
        "description": "Statistik agregat dan ekspor CSV (pimpinan/auditor/satgas).",
    },
    {
        "name": "SIMPUL Konten",
        "description": "Halaman panduan, hak korban, prosedur, dan kontak pendampingan.",
    },
    {"name": "Notifikasi", "description": "Notifikasi generik tanpa detail kasus."},
]

_ERROR_CODES: tuple[int, ...] = (400, 401, 403, 404, 409, 413, 422, 429, 500, 503)


def _codes(*values: int) -> tuple[int, ...]:
    return values


# Setiap kunci: (METODE HTTP, path tanpa prefix /api/v1).
# `public`: tidak memerlukan Authorization; `cookie`: alternatif keamanan cookie refresh.
_OPERATIONS: dict[tuple[str, str], dict[str, Any]] = {
    ("GET", "/health"): {
        "codes": _codes(500, 503),
        "public": True,
        "summary": "Status kesehatan layanan dan database",
    },
    ("POST", "/auth/login"): {
        "codes": _codes(401, 422, 429, 500, 503),
        "public": True,
        "request": {"identifier": "20240001", "password": "password-rahasia"},
        "response": {
            "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
            "token_type": "bearer",
            "expires_in": 900,
        },
    },
    ("POST", "/auth/refresh"): {
        "codes": _codes(401, 403, 422, 429, 500, 503),
        "public": True,
        "cookie": True,
        "request": {"refresh_token": "opaque-refresh-token"},
    },
    ("POST", "/auth/logout"): {
        "codes": _codes(401, 403, 422, 500, 503),
        "public": True,
        "cookie": True,
        "request": {"refresh_token": "opaque-refresh-token"},
        "response": {"message": "Berhasil keluar."},
    },
    ("GET", "/auth/me"): {
        "codes": _codes(401, 403, 500, 503),
    },
    ("GET", "/users"): {"codes": _codes(401, 403, 422, 500, 503)},
    ("POST", "/users"): {
        "codes": _codes(401, 403, 409, 422, 500, 503),
        "request": {
            "nim_nip": "20240001",
            "name": "Mahasiswa Contoh",
            "email": "mahasiswa@example.ac.id",
            "password": "password-awal",
            "prodi_code": "PRODI-TEST",
            "role_codes": ["mahasiswa"],
        },
    },
    ("POST", "/users/import"): {
        "codes": _codes(401, 403, 409, 422, 500, 503),
        "request": {
            "csv_content": (
                "nim_nip,name,email,prodi_code\n"
                "20240001,Mahasiswa Contoh,mahasiswa@example.ac.id,PRODI-TEST\n"
            )
        },
    },
    ("GET", "/users/{user_id}"): {"codes": _codes(401, 403, 404, 422, 500, 503)},
    ("PATCH", "/users/{user_id}"): {"codes": _codes(401, 403, 404, 409, 422, 500, 503)},
    ("GET", "/simpul/status"): {
        "codes": _codes(500),
        "public": True,
        "summary": "Status modul SIMPUL",
    },
    ("GET", "/simpul/report-categories"): {"codes": _codes(500, 503), "public": True},
    ("POST", "/simpul/reports"): {
        "codes": _codes(401, 413, 422, 429, 500, 503),
        "optional_auth": True,
        "request": {
            "category_code": "akademik",
            "identity_mode": "ANONIM",
            "description": "Uraian kejadian...",
            "location": "Gedung A",
            "incident_at": "2026-12-24T10:00:00Z",
            "related_party": "",
            "contact_pref": "email",
            "urgency": "normal",
        },
        "response": {
            "ticket_no": "SFT-7F3A9C12E4B056D8",
            "access_pin": "482913",
            "identity_mode": "ANONIM",
            "status": "diajukan",
            "created_at": "2026-12-24T10:05:00Z",
        },
    },
    ("POST", "/simpul/reports/track"): {
        "codes": _codes(401, 404, 422, 429, 500, 503),
        "public": True,
        "request": {"ticket_no": "SFT-7F3A9C12E4B056D8", "access_pin": "482913"},
        "response": {"track_session_token": "eyJ...", "expires_in": 1800},
    },
    ("GET", "/simpul/reports/mine"): {"codes": _codes(401, 403, 500, 503)},
    ("GET", "/simpul/reports/{ticket_no}"): {
        "codes": _codes(401, 403, 404, 500, 503),
        "optional_auth": True,
    },
    ("POST", "/simpul/reports/{ticket_no}/messages"): {
        "codes": _codes(401, 403, 404, 409, 422, 500, 503),
        "optional_auth": True,
        "request": {"body": "Informasi tambahan dari pelapor."},
    },
    ("POST", "/simpul/reports/{ticket_no}/evidence"): {
        "codes": _codes(401, 403, 404, 409, 413, 422, 500, 503),
        "optional_auth": True,
        "response": {"file_ids": ["00000000-0000-0000-0000-000000000001"]},
    },
    ("POST", "/simpul/reports/{ticket_no}/cancel"): {
        "codes": _codes(401, 403, 404, 409, 500, 503),
        "optional_auth": True,
        "response": {"ticket_no": "SFT-7F3A9C12E4B056D8", "status": "batal"},
    },
    ("GET", "/simpul/reports/{ticket_no}/evidence/{file_id}"): {
        "codes": _codes(401, 403, 404, 422, 500, 503),
        "optional_auth": True,
    },
    ("GET", "/simpul/staff/reports"): {"codes": _codes(401, 403, 422, 500, 503)},
    ("GET", "/simpul/staff/reports/{report_id}"): {"codes": _codes(401, 403, 404, 422, 500, 503)},
    ("PATCH", "/simpul/staff/reports/{report_id}/status"): {
        "codes": _codes(401, 403, 404, 409, 422, 500, 503),
        "request": {"to_status": "diverifikasi", "note": "Bukti valid.", "reported_user_id": None},
    },
    ("PATCH", "/simpul/staff/reports/{report_id}/category"): {
        "codes": _codes(401, 403, 404, 409, 422, 500, 503),
    },
    ("POST", "/simpul/staff/reports/{report_id}/messages"): {
        "codes": _codes(401, 403, 404, 422, 500, 503),
        "request": {"body": "Mohon informasi tambahan terkait lokasi kejadian."},
    },
    ("POST", "/simpul/staff/reports/{report_id}/assignments"): {
        "codes": _codes(401, 403, 404, 409, 422, 500, 503),
        "request": {
            "officer_id": "00000000-0000-0000-0000-000000000003",
            "note": "Tolong segera tindak lanjuti.",
        },
    },
    ("POST", "/simpul/reports/{ticket_no}/mediation"): {
        "codes": _codes(401, 403, 404, 409, 422, 500, 503),
        "optional_auth": True,
        "request": {"note": "Mohon bantuan mediasi pimpinan."},
    },
    ("GET", "/simpul/mediations"): {"codes": _codes(401, 403, 422, 500, 503)},
    ("GET", "/simpul/mediations/agreements/monitoring"): {"codes": _codes(401, 403, 500, 503)},
    ("GET", "/simpul/mediations/{mediation_id}"): {"codes": _codes(401, 403, 404, 422, 500, 503)},
    ("PATCH", "/simpul/mediations/{mediation_id}/schedule"): {
        "codes": _codes(401, 403, 404, 409, 422, 500, 503),
        "request": {
            "mediator_id": "00000000-0000-0000-0000-000000000003",
            "scheduled_at": "2026-12-26T14:00:00Z",
            "place": "Ruang Rapat Dekanat",
            "note": "Jadwal tentatif.",
        },
    },
    ("PATCH", "/simpul/mediations/{mediation_id}/result"): {
        "codes": _codes(401, 403, 404, 409, 422, 500, 503)
    },
    ("POST", "/simpul/mediations/{mediation_id}/agreements"): {
        "codes": _codes(401, 403, 404, 409, 422, 500, 503)
    },
    ("PATCH", "/simpul/mediations/{mediation_id}/agreements/{agreement_id}"): {
        "codes": _codes(401, 403, 404, 409, 422, 500, 503)
    },
    ("POST", "/simpul/aspirations"): {
        "codes": _codes(401, 403, 422, 500, 503),
        "request": {"topic": "Saran Fasilitas", "content": "Mohon perbaikan AC di Ruang 301."},
    },
    ("GET", "/simpul/aspirations/mine"): {"codes": _codes(401, 403, 500, 503)},
    ("GET", "/simpul/staff/aspirations"): {"codes": _codes(401, 403, 422, 500, 503)},
    ("PATCH", "/simpul/staff/aspirations/{aspiration_id}"): {
        "codes": _codes(401, 403, 404, 409, 422, 500, 503)
    },
    ("POST", "/simpul/reports/{ticket_no}/feedback"): {
        "codes": _codes(401, 403, 404, 409, 422, 500, 503),
        "optional_auth": True,
        "request": {"rating": 5, "comment": "Penanganan cepat dan jelas."},
    },
    ("GET", "/simpul/dashboard"): {"codes": _codes(401, 403, 500, 503)},
    ("GET", "/simpul/dashboard/export.csv"): {"codes": _codes(401, 403, 500, 503)},
    ("GET", "/simpul/content"): {"codes": _codes(500, 503), "public": True},
    ("GET", "/simpul/content/{code}"): {"codes": _codes(404, 422, 500, 503), "public": True},
    ("PUT", "/simpul/staff/content/{code}"): {
        "codes": _codes(401, 403, 404, 422, 500, 503),
        "request": {"title": "Panduan Pelaporan", "body": "Teks panduan..."},
    },
    ("GET", "/notifications"): {"codes": _codes(401, 403, 422, 500, 503)},
    ("GET", "/notifications/unread-count"): {"codes": _codes(401, 403, 500, 503)},
    ("PATCH", "/notifications/{notification_id}/read"): {
        "codes": _codes(401, 403, 404, 422, 500, 503)
    },
}


def _error_example(code: int) -> dict[str, Any]:
    if code == 422:
        code_name = "validation_error"
    elif code == 500:
        code_name = "internal_error"
    else:
        code_name = f"http_{code}"
    return {
        "error": {
            "code": code_name,
            "message": HTTP_ERROR_MESSAGES.get(code, "Permintaan gagal diproses."),
            "request_id": "01234567-89ab-cdef-0123-456789abcdef",
        }
    }


def install_openapi(app: FastAPI) -> None:
    def custom_openapi():
        if app.openapi_schema:
            return app.openapi_schema

        prefix = "/api/v1"
        openapi_schema = get_openapi(
            title=app.title,
            version="1.0.0",
            summary="Backend REST API untuk SIMPUL FT.",
            description=(
                "API pengaduan, mediasi, aspirasi, dashboard agregat, dan notifikasi SIMPUL FT.\n\n"
                "### Autentikasi\n"
                "* **Bearer Auth**: `Authorization: Bearer <access_token>` "
                "pada endpoint terlindungi.\n"
                "* **Cookie Auth**: `simpul_refresh` (HttpOnly) dan `simpul_csrf` "
                "di `/api/v1/auth`; kirim `X-CSRF-Token` "
                "untuk `/auth/refresh` dan `/auth/logout`.\n"
                "* **Pelapor anonim / pelacakan**: `X-Track-Token` dari `/simpul/reports/track`, "
                "atau `X-Report-PIN` untuk unduh bukti dan penilaian.\n\n"
                "### Penanganan Error\n"
                "Semua error memakai `ErrorResponse` (`error.code`, `error.message`, "
                "`error.request_id`, opsional `error.details`) dengan header `X-Request-ID` "
                "yang sama. Detail internal tidak dikirim ke klien.\n\n"
                "### Privasi\n"
                "Mode `ANONIM` tidak menyimpan identitas pelapor; `RAHASIA` hanya terlihat oleh "
                "petugas berwenang/audit; laporan sensitif dan agregatnya dibatasi; notifikasi "
                "tidak memuat detail kasus."
            ),
            routes=app.routes,
            tags=TAGS_METADATA,
        )

        openapi_schema.setdefault("components", {}).setdefault("securitySchemes", {})[
            "SimpulRefreshCookie"
        ] = {
            "type": "apiKey",
            "in": "cookie",
            "name": "simpul_refresh",
            "description": "Opaque refresh token (HttpOnly) + header X-CSRF-Token.",
        }
        openapi_schema["components"]["securitySchemes"]["SimpulCsrfHeader"] = {
            "type": "apiKey",
            "in": "header",
            "name": "X-CSRF-Token",
            "description": "Nilai cookie simpul_csrf, wajib saat memakai cookie refresh.",
        }
        openapi_schema.setdefault("components", {}).setdefault("parameters", {}).update(
            {
                "TrackTokenHeader": {
                    "name": "X-Track-Token",
                    "in": "header",
                    "required": False,
                    "description": (
                        "Token sesi pelacakan dari /simpul/reports/track (TTL 30 menit)."
                    ),
                    "schema": {"type": "string"},
                },
                "ReportPinHeader": {
                    "name": "X-Report-PIN",
                    "in": "header",
                    "required": False,
                    "description": "PIN 6 digit laporan, untuk unduh bukti atau penilaian.",
                    "schema": {"type": "string"},
                },
            }
        )

        schemas = openapi_schema["components"]["schemas"]
        for path, path_item in openapi_schema["paths"].items():
            suffix = path[len(prefix) :] if path.startswith(prefix) else path
            for method, operation in path_item.items():
                meta = _OPERATIONS.get((method.upper(), suffix), {})
                codes = meta.get("codes", _ERROR_CODES)

                if meta.get("cookie"):
                    operation["security"] = [{"SimpulRefreshCookie": [], "SimpulCsrfHeader": []}]
                elif meta.get("public"):
                    operation["security"] = []
                elif meta.get("optional_auth"):
                    operation["security"] = [{}, {"HTTPBearer": []}]

                # Gabungkan kode dari meta + kode error yang sudah ada (mis. 422 otomatis FastAPI).
                all_codes = list(codes)
                for sc in operation.get("responses", {}):
                    try:
                        sci = int(sc)
                    except ValueError:
                        continue
                    if sci >= 400 and sci not in all_codes:
                        all_codes.append(sci)

                for code in all_codes:
                    description = HTTP_ERROR_MESSAGES.get(code, "Permintaan gagal diproses.")
                    if code == 422:
                        description = "Validasi gagal atau parameter tidak valid."
                    response = operation["responses"].setdefault(
                        str(code), {"description": description}
                    )
                    response["description"] = description
                    response.setdefault("content", {}).setdefault("application/json", {})[
                        "schema"
                    ] = {"$ref": "#/components/schemas/ErrorResponse"}
                    response["content"]["application/json"]["example"] = _error_example(code)

                # Contoh success response dari skema bila tersedia.
                for status_code, response in operation["responses"].items():
                    if not status_code.startswith("2"):
                        continue
                    media = response.get("content", {}).get("application/json")
                    if media is None:
                        continue
                    ref = media.get("schema", {}).get("$ref", "")
                    schema_name = ref.rsplit("/", 1)[-1]
                    schema_example = schemas.get(schema_name, {}).get("examples")
                    if schema_example and "example" not in media:
                        media["example"] = schema_example[0]

                ex = meta.get("request")
                if ex and "requestBody" in operation:
                    for media_type, media in operation["requestBody"]["content"].items():
                        if media_type == "application/json":
                            media["example"] = ex
                        elif media_type == "multipart/form-data":
                            media.setdefault("encoding", {})

                ex = meta.get("response")
                if ex:
                    for status_code, response in operation["responses"].items():
                        if status_code.startswith("2"):
                            response.setdefault("content", {}).setdefault("application/json", {})[
                                "example"
                            ] = ex

        app.openapi_schema = openapi_schema
        return app.openapi_schema

    app.openapi = custom_openapi
