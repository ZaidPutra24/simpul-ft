# SRS — SIMPUL FT

Disusun untuk Zaid · Versi 1.0 (draf) · 21 Desember 2026

## 1. Arsitektur dan teknologi

| Lapisan | Pilihan |
| --- | --- |
| Frontend | React + Vite + TypeScript, Tailwind CSS, React Router, TanStack Query, React Hook Form + Zod |
| Backend | FastAPI, Pydantic v2, SQLAlchemy 2, Alembic |
| Database | MySQL 8.4 |
| Berkas | Penyimpanan privat (MinIO atau folder di luar web root) |
| Auth | JWT access token pendek + refresh token di cookie httpOnly; password Argon2 |
| Deploy | Nginx, HTTPS |

Backend disusun per lapisan router, service, repository, dan schema dengan modul `auth`, `users`, `simpul`, `notifications`, `files`, dan `audit`. Struktur disiapkan agar modul lain dapat ditambahkan kemudian, tanpa mengimplementasikan modul di luar SIMPUL FT pada tahap ini.

Tahap fondasi menyediakan `GET /api/v1/health`, yang memeriksa konektivitas database, serta format respons error JSON seragam dan CORS terkonfigurasi dari environment.

## 2. Kebutuhan fungsional SIMPUL FT

| ID | Kebutuhan |
| --- | --- |
| FR-AUTH-01 | Login dengan NIM/NIP atau email dan password |
| FR-AUTH-02 | Kontrol akses berbasis peran di setiap endpoint |
| FR-AUTH-03 | Super Admin mengelola akun dan mengimpor mahasiswa dari CSV |
| FR-SIM-01 | Formulir: kategori, uraian, lokasi, waktu, pihak terkait, bukti, cara komunikasi |
| FR-SIM-02 | Mode identitas TERBUKA, RAHASIA, ANONIM |
| FR-SIM-03 | Nomor tiket otomatis dan bukti penerimaan |
| FR-SIM-04 | Verifikasi, klasifikasi, tingkat urgensi, disposisi |
| FR-SIM-05 | Pesan dua arah antara pelapor dan petugas tanpa membuka identitas anonim |
| FR-SIM-06 | Eskalasi kasus sensitif ke Satgas PPKPT |
| FR-SIM-07 | Halaman hak korban, prosedur, dan rujukan pendampingan |
| FR-SIM-08 | Mediasi: permohonan, jadwal, mediator, hasil, kesepakatan, monitoring |
| FR-SIM-09 | Aspirasi terpisah dari pengaduan |
| FR-SIM-10 | Penilaian layanan setelah laporan selesai |
| FR-SIM-11 | Dashboard: jumlah per kategori dan status, waktu respons dan penyelesaian, persentase ditindaklanjuti, kepuasan, tren |

## 3. Aturan bisnis

Dokumen sumber menyertakan alur status dan beberapa aturan sebagai usulan yang belum disetujui pemilik kebutuhan. Implementasi fitur pengaduan tidak boleh mengunci usulan tersebut sebelum mendapat konfirmasi.

Aturan yang eksplisit dalam dokumen sumber:

- Perubahan status dicatat dengan waktu, pelaku, dan catatan.
- Kategori sensitif (Kekerasan, Perundungan, Diskriminasi) diarahkan ke Satgas dan tidak dapat dimediasi.
- Petugas yang disebut sebagai pihak terlapor tidak boleh ditugaskan pada laporan tersebut.

Alur final perlu dikonfirmasi dengan Satgas PPKPT universitas sebelum fitur terkait dibangun.

## 4. Endpoint API yang direncanakan

Prefix API: `/api/v1`.

| Method | Endpoint | Akses |
| --- | --- | --- |
| POST | `/auth/login`, `/auth/refresh`, `/auth/logout` | Publik |
| POST | `/reports` | Publik (anonim) / Mahasiswa |
| POST | `/reports/track` | Publik dengan tiket + PIN |
| GET | `/reports`, `/reports/{id}` | Sesuai peran dan penugasan |
| PATCH | `/reports/{id}/status` | Admin, petugas, Satgas |
| POST | `/reports/{id}/assignments` | Admin, Satgas |
| POST | `/reports/{id}/messages`, `/attachments` | Pelapor, petugas ditugaskan |
| POST | `/reports/{id}/mediations` | Mahasiswa, petugas |
| PATCH | `/mediations/{id}` | Mediator |
| GET, POST | `/aspirations` | Mahasiswa, admin |
| POST | `/feedbacks` | Pelapor / pengguna layanan |
| GET | `/dashboard/simpul` | Pimpinan, auditor |

## 5. Halaman frontend

- Publik: beranda, login, buat laporan, lacak tiket, panduan dan hak korban.
- Mahasiswa: dashboard, laporan saya, aspirasi, umpan balik.
- Admin/Petugas/Satgas: antrean laporan, detail dan disposisi, jadwal mediasi.
- Pimpinan/Auditor: dashboard SIMPUL.

## 6. Kebutuhan non-fungsional

| ID | Aspek | Kebutuhan |
| --- | --- | --- |
| NFR-01 | Keamanan | HTTPS, validasi input, rate limit pada login, lapor, dan lacak; proteksi CSRF untuk cookie |
| NFR-02 | Privasi | Identitas dan uraian kasus sensitif dienkripsi di database |
| NFR-03 | Anonimitas | Laporan anonim tidak menyimpan user_id, alamat IP, atau metadata foto (EXIF) |
| NFR-04 | Audit | Setiap akses ke kasus sensitif dicatat; log tidak bisa diubah dari aplikasi |
| NFR-05 | Berkas | Whitelist tipe, maks. 20 MB per berkas, pindai malware, unduh lewat endpoint berizin |
| NFR-06 | Performa | 95% permintaan < 2 detik untuk 500 pengguna bersamaan |
| NFR-07 | Ketersediaan | 99% per bulan, backup harian terenkripsi, uji restore berkala |
| NFR-08 | Antarmuka | Responsif mulai lebar 360 px, Bahasa Indonesia, kontras terbaca |

## 7. Kepatuhan

- Permendikbudristek No. 55 Tahun 2024: alur eskalasi harus mengikuti Satgas PPKPT.
- UU No. 12 Tahun 2022 (TPKS), Pasal 23: perkara kekerasan seksual tidak diselesaikan di luar peradilan, kecuali terhadap pelaku anak.
- UU No. 27 Tahun 2022 (Pelindungan Data Pribadi): perlu persetujuan, pembatasan akses, dan masa simpan data.

Aturan alur final perlu dikonfirmasi dengan Satgas PPKPT universitas sebelum dibangun.

## 8. Skenario uji penerimaan

- Admin umum membuka laporan sensitif: ditolak (403).
- Permintaan mediasi untuk kasus kekerasan: ditolak.
- Lacak dengan PIN salah berulang: dibatasi.
