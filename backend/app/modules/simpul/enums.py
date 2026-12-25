from enum import StrEnum


class IdentityMode(StrEnum):
    TERBUKA = "TERBUKA"
    RAHASIA = "RAHASIA"
    ANONIM = "ANONIM"


class ReportStatus(StrEnum):
    DIAJUKAN = "diajukan"
    DIVERIFIKASI = "diverifikasi"
    DITOLAK = "ditolak"
    DITUGASKAN = "ditugaskan"
    DALAM_PENANGANAN = "dalam_penanganan"
    MENUNGGU_PELAPOR = "menunggu_pelapor"
    SELESAI = "selesai"
    DITUTUP = "ditutup"
    DIBATALKAN = "dibatalkan"


class MediationStatus(StrEnum):
    DIAJUKAN = "diajukan"
    DIJADWALKAN = "dijadwalkan"
    BERLANGSUNG = "berlangsung"
    SELESAI = "selesai"
    DIBATALKAN = "dibatalkan"
    DITOLAK = "ditolak"


class MediationAgreementStatus(StrEnum):
    AKTIF = "aktif"
    TERPENUHI = "terpenuhi"
    TERLAMBAT = "terlambat"
    DIBATALKAN = "dibatalkan"


class AspirationStatus(StrEnum):
    DIAJUKAN = "diajukan"
    DITINJAU = "ditinjau"
    DITANGGAPI = "ditanggapi"
    DITUTUP = "ditutup"
