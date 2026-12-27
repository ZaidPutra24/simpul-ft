from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import current_user_roles
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import User
from app.modules.notifications.models import ContentPage

DEFAULT_CONTENT_PAGES: dict[str, tuple[str, str]] = {
    "panduan": (
        "Panduan Layanan SIMPUL FT",
        "SIMPUL FT (Sistem Informasi, Mediasi, Pengaduan, dan Umpan Balik) adalah kanal resmi "
        "Fakultas Teknik Universitas Halu Oleo untuk menyampaikan pengaduan, mengajukan mediasi, "
        "dan memberikan aspirasi.\n\n"
        "1. Kategori Laporan\n"
        "- Kategori Sensitif (ditangani terbatas oleh Satgas PPKPT): Kekerasan, Perundungan, "
        "dan Diskriminasi.\n"
        "- Kategori Umum: Akademik, Administrasi, Fasilitas, Layanan (Etika Pelayanan), dan "
        "Lainnya.\n\n"
        "2. Pilihan Mode Identitas Pelapor\n"
        "- Anonim: identitas akun tidak dicatat pada laporan. Pantau laporan menggunakan nomor "
        "tiket dan PIN 6 digit.\n"
        "- Rahasia: identitas disimpan terenkripsi dan disembunyikan dari petugas lapangan.\n"
        "- Terbuka: identitas terlihat oleh petugas yang menangani laporan.\n\n"
        "3. Cara Membuat & Memantau Laporan\n"
        "- Buka menu Buat Laporan, pilih kategori dan mode identitas, isi lokasi, waktu, "
        "kronologi kejadian, preferensi komunikasi aman, serta unggah bukti pendukung bila ada "
        "(JPG, PNG, atau WebP, maks. 5 berkas, 20 MB per berkas).\n"
        "- Setelah dikirim, simpan nomor tiket dan PIN 6 digit dengan baik karena PIN hanya "
        "ditampilkan satu kali.\n"
        "- Untuk memantau perkembangan, berkirim pesan aman, mengunduh bukti, membatalkan "
        "laporan (saat status Diajukan), atau memberi penilaian layanan (saat status Selesai), "
        "buka menu Lacak Tiket.\n"
        "- Laporan mode Terbuka dan Rahasia juga tampil otomatis di Dashboard Saya tanpa perlu "
        "PIN.\n\n"
        "4. Modul Aspirasi (Non-Pengaduan)\n"
        "Gunakan menu Aspirasi untuk menyampaikan usulan peningkatan fasilitas, sistem "
        "perkuliahan, pelayanan akademik, kegiatan kemahasiswaan, atau masukan kebijakan fakultas.",
    ),
    "hak_korban": (
        "Hak Korban dan Perlindungan Pelapor",
        "SIMPUL FT menyediakan perlindungan khusus bagi pelapor maupun korban, terutama pada "
        "laporan berkategori Kekerasan, Perundungan, dan Diskriminasi:\n\n"
        "1. Kerahasiaan Identitas\n"
        "Identitas pelapor dan korban dapat dirahasiakan dari pihak terlapor maupun petugas yang "
        "tidak berwenang. Pada mode Anonim, identitas akun tidak dicatat di server.\n\n"
        "2. Akses Terbatas oleh Unit Berwenang\n"
        "Laporan berkategori sensitif hanya dapat diakses oleh Satgas PPKPT dan pengawas resmi "
        "yang memiliki kewenangan. Admin SIMPUL maupun petugas lapangan umum tidak dapat membaca "
        "isi laporan sensitif.\n\n"
        "3. Pencegahan Konflik Kepentingan\n"
        "Akun pihak terlapor dapat ditandai pada proses verifikasi sehingga secara sistem "
        "diblokir dari akses laporan, bukti, dan notifikasi terkait kasus tersebut.\n\n"
        "4. Keamanan Data dan Bukti\n"
        "Uraian laporan, preferensi kontak, dan berkas bukti dienkripsi dan disimpan di "
        "penyimpanan privat di luar folder publik. Setiap akses terhadap kasus sensitif tercatat "
        "di log audit sistem.\n\n"
        "5. Komunikasi Aman Tanpa Membuka Identitas\n"
        "Pelapor dapat menggunakan jalur komunikasi aman di dalam aplikasi melalui menu Lacak "
        "Tiket tanpa perlu mencantumkan nomor telepon atau kontak pribadi.\n\n"
        "6. Pemantauan Tindak Lanjut & Evaluasi\n"
        "Pelapor berhak memantau status penanganan laporan hingga selesai dan memberikan "
        "penilaian layanan secara objektif.",
    ),
    "prosedur": (
        "Prosedur Penanganan Laporan",
        "Setiap laporan di SIMPUL FT mendapatkan nomor tiket otomatis dan diproses melalui "
        "tahapan berikut:\n\n"
        "1. Diajukan (Laporan Diterima)\n"
        "Sistem menerbitkan nomor tiket dan PIN akses 6 digit. Pelapor masih dapat membatalkan "
        "laporan pada tahap ini apabila diperlukan.\n\n"
        "2. Diverifikasi (Verifikasi Awal)\n"
        "Petugas berwenang memeriksa kelengkapan dan kesesuaian kategori laporan. Target respons "
        "awal:\n"
        "- Kategori sensitif (Kekerasan, Perundungan, Diskriminasi): 1 x 24 jam.\n"
        "- Kategori umum lainnya: 3 hari kerja.\n\n"
        "3. Ditugaskan\n"
        "Laporan diarahkan kepada petugas penanggung jawab atau Satgas PPKPT sesuai kategori "
        "dan kewenangan.\n\n"
        "4. Dalam Penanganan\n"
        "Petugas melakukan klarifikasi, tindak lanjut, serta komunikasi aman dengan pelapor bila "
        "diperlukan keterangan tambahan. Status dapat berubah menjadi Menunggu Pelapor jika "
        "sistem menunggu tanggapan dari pelapor.\n\n"
        "5. Mediasi (Khusus Kategori Non-Sensitif)\n"
        "Untuk persoalan akademik, administrasi, fasilitas, layanan, atau lainnya yang dapat "
        "diselesaikan secara fasilitasi, pelapor dapat mengajukan permohonan mediasi. Proses "
        "mencakup penjadwalan pertemuan, penunjukan mediator, catatan hasil mediasi, kesepakatan "
        "penyelesaian, dan pemantauan pelaksanaan kesepakatan. Mekanisme mediasi tidak digunakan "
        "pada kategori sensitif.\n\n"
        "6. Selesai & Ditutup\n"
        "Hasil penanganan disampaikan secara aman kepada pelapor. Setelah status Selesai, "
        "pelapor dapat memberikan penilaian layanan (1 sampai 5 bintang dan komentar) sebagai "
        "bahan evaluasi mutu fakultas.",
    ),
    "kontak_pendampingan": (
        "Kontak dan Rujukan Pendampingan",
        "Apabila Anda membutuhkan bantuan, pendampingan, atau informasi lebih lanjut terkait "
        "laporan di lingkungan Fakultas Teknik Universitas Halu Oleo, gunakan kanal resmi "
        "berikut:\n\n"
        "1. Kanal Pesan Aman SIMPUL FT (Direkomendasikan)\n"
        "Untuk menjaga kerahasiaan, Anda dapat berkomunikasi langsung dengan petugas yang "
        "menangani laporan melalui menu Lacak Tiket menggunakan nomor tiket dan PIN 6 digit "
        "(tanpa perlu membagikan nomor pribadi).\n\n"
        "2. Satgas PPKPT Fakultas Teknik UHO\n"
        "Menangani rujukan dan pendampingan untuk laporan berkategori Kekerasan, Perundungan, "
        "dan Diskriminasi secara terbatas dan rahasia.\n\n"
        "3. Admin SIMPUL FT\n"
        "Menangani informasi umum, pertanyaan teknis layanan, serta koordinasi laporan kategori "
        "Akademik, Administrasi, Fasilitas, Layanan, dan Lainnya.\n\n"
        "Catatan: Nomor telepon, alamat email resmi unit, jam layanan, dan lokasi ruang "
        "pendampingan dapat diperbarui langsung oleh Admin SIMPUL atau Super Admin melalui menu "
        "Kelola Konten sesuai data resmi Fakultas Teknik UHO.",
    ),
}

# Alias untuk kompatibilitas impor lama
PLACEHOLDERS = DEFAULT_CONTENT_PAGES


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
