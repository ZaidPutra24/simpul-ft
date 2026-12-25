# PRD — SIMPUL FT

Disusun untuk Zaid · Versi 1.0 (draf) · 21 Desember 2026

## 1. Latar belakang dan tujuan

Fakultas Teknik membutuhkan satu kanal untuk pengaduan dan aspirasi mahasiswa. Tujuannya:

- Setiap laporan memiliki tiket, status, penanggung jawab, dan tindak lanjut yang dapat dipantau.
- Identitas korban dan pelapor terlindungi.

## 2. Pengguna

| Peran | Kebutuhan utama |
| --- | --- |
| Pelapor tanpa login | Mengirim dan melacak laporan anonim |
| Mahasiswa | Melapor, melacak, dan memberi nilai |
| Admin SIMPUL | Memverifikasi, mengklasifikasi, dan mendisposisikan |
| Petugas penanganan / mediator | Menangani laporan yang ditugaskan |
| Satgas PPKPT | Menangani kasus kekerasan, perundungan, dan diskriminasi |
| Pimpinan (Dekan, WD, Kajur) | Melihat dashboard agregat |
| Auditor internal | Membaca data evaluasi yang diizinkan |
| Super Admin | Mengelola akun, peran, dan konfigurasi |

## 3. Ruang lingkup dan prioritas

| Prioritas | Cakupan |
| --- | --- |
| P0 (MVP) | Formulir pengaduan, anonim, tiket, pelacakan, verifikasi, disposisi, kanal perlindungan |
| P1 | Mediasi, aspirasi, umpan balik, dashboard pimpinan |
| P2 | Ekspor rekap dan tren per semester |

Di luar lingkup versi 1: aplikasi mobile native, chatbot, integrasi SIAKAD penuh, dan proses investigasi resmi Satgas. Portal hanya menerima, meneruskan, dan mencatat status.

## 4. User story utama

| ID | User story | Kriteria terima |
| --- | --- | --- |
| US-01 | Sebagai pelapor, saya ingin melapor secara anonim | Laporan terkirim tanpa login; kode tiket dan PIN tampil satu kali |
| US-02 | Sebagai pelapor, saya ingin melacak laporan | Dengan tiket dan PIN terlihat status, riwayat, dan pesan petugas |
| US-03 | Sebagai admin, saya ingin mendisposisikan laporan | Laporan memiliki penanggung jawab dan tercatat di riwayat |
| US-04 | Sebagai korban, saya ingin identitas saya terbatas | Hanya anggota Satgas yang ditugaskan dapat membukanya, dan aksesnya tercatat |

## 5. Metrik keberhasilan (target usulan)

| Metrik | Target |
| --- | --- |
| Respons awal laporan sensitif | ≤ 1 × 24 jam |
| Respons awal laporan lain | ≤ 3 hari kerja |
| Laporan yang ditindaklanjuti | ≥ 90% |
| Kepuasan pengguna | ≥ 4 dari 5 |

## 6. Rencana rilis

| Fase | Isi | Perkiraan |
| --- | --- | --- |
| 1 | Fondasi: autentikasi, peran, skema database, layout | 2 minggu |
| 2 | SIMPUL FT P0 | 3 minggu |
| 3 | SIMPUL FT P1 | 3 minggu |
| 4 | P2, uji keamanan, UAT, deploy | 2 minggu |

Perkiraan ini mengasumsikan tim kecil 2–3 pengembang paruh waktu.

## 7. Keputusan teknis

Untuk implementasi SIMPUL FT, database yang digunakan adalah **MySQL**. Skema dikelola melalui migrasi Alembic.

## 8. Catatan keputusan

Dokumen sumber menandai sejumlah aturan sebagai usulan yang perlu disetujui pemilik kebutuhan, termasuk urutan status, status tambahan, mode identitas, kategori anonim, dan pembatasan mediasi. Aturan-aturan tersebut belum ditetapkan oleh implementasi fondasi ini. Alur final terkait Satgas PPKPT perlu dikonfirmasi sebelum fitur penanganan kasus sensitif dibangun.
