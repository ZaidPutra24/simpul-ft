from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import current_user_roles
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import User
from app.modules.notifications.models import ContentPage

PLACEHOLDERS: dict[str, tuple[str, str]] = {
    "panduan": (
        "Panduan SIMPUL FT (Placeholder)",
        "[PLACEHOLDER: isi panduan umum penggunaan layanan oleh admin.]\n"
        "Teks ini belum disetujui dan bukan konten final.",
    ),
    "hak_korban": (
        "Hak Korban (Placeholder)",
        "[PLACEHOLDER: isi daftar hak korban sesuai kebijakan resmi kampus.]\n"
        "Teks ini belum disetujui dan bukan konten final.",
    ),
    "prosedur": (
        "Prosedur Penanganan (Placeholder)",
        "[PLACEHOLDER: isi tahapan prosedur penanganan laporan sesuai SOP resmi.]\n"
        "Teks ini belum disetujui dan bukan konten final.",
    ),
    "kontak_pendampingan": (
        "Kontak Pendampingan (Placeholder)",
        "[PLACEHOLDER: isi nama unit, kanal resmi, dan nomor kontak resmi pendampingan "
        "oleh admin.]\n"
        "Belum ada nomor kontak yang dimasukkan. Jangan mengarang nomor kontak.\n"
        "Teks ini belum disetujui dan bukan konten final.",
    ),
}


class ContentService:
    def __init__(self, session: Session) -> None:
        self.session = session

    def ensure_pages(self) -> None:
        existing = set(self.session.scalars(select(ContentPage.code)))
        for code, (title, body) in PLACEHOLDERS.items():
            if code not in existing:
                self.session.add(ContentPage(code=code, title=title, body=body))
        self.session.commit()

    def list_pages(self) -> list[ContentPage]:
        self.ensure_pages()
        return list(self.session.scalars(select(ContentPage).order_by(ContentPage.code.asc())))

    def get_page(self, code: str) -> ContentPage:
        self.ensure_pages()
        page = self.session.scalar(select(ContentPage).where(ContentPage.code == code))
        if page is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Konten tidak ditemukan."
            )
        return page

    def update_page(self, code: str, *, title: str, body: str, user: User) -> ContentPage:
        roles = set(current_user_roles(user, self.session))
        if not roles.intersection({RoleCode.ADMIN_SIMPUL.value, RoleCode.SUPER_ADMIN.value}):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")
        self.ensure_pages()
        page = self.get_page(code)
        page.title = title.strip()
        page.body = body.strip()
        page.updated_by = user.id
        self.session.commit()
        self.session.refresh(page)
        return page
