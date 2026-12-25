from enum import StrEnum


class RoleCode(StrEnum):
    MAHASISWA = "mahasiswa"
    ADMIN_SIMPUL = "admin_simpul"
    PETUGAS_SIMPUL = "petugas_simpul"
    SATGAS_PPKPT = "satgas_ppkpt"
    PIMPINAN = "pimpinan"
    AUDITOR = "auditor"
    SUPER_ADMIN = "super_admin"
