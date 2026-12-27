# SIMPUL FT API — Kontrak Lengkap (Tahap 1–11)

Base URL: `http://127.0.0.1:8000/api/v1` (semua path di bawah relatif terhadap `/api/v1`).

Dokumen ini adalah kontrak tunggal untuk frontend dan integrator. Spesifikasi mesin: Swagger UI
`/docs`, ReDoc `/redoc`, OpenAPI JSON `/openapi.json`. Koleksi siap impor:
[`postman/SIMPUL-FT.postman_collection.json`](../postman/SIMPUL-FT.postman_collection.json)
+ [`postman/SIMPUL-FT.postman_environment.json`](../postman/SIMPUL-FT.postman_environment.json).
Data demo palsu development: [`backend/app/db/seed_demo.py`](../backend/app/db/seed_demo.py).

---

## 1. CORS dan cookie (terkonfirmasi untuk frontend)

Frontend development berjalan di `http://localhost:5173` **atau** `http://127.0.0.1:5173`.

| Pengaturan | Nilai development | Keterangan |
| --- | --- | --- |
| `CORS_ORIGINS` | `["http://localhost:5173", "http://127.0.0.1:5173"]` | Origin eksplisit; `allow_credentials=true`, semua method/header diizinkan |
| `AUTH_REFRESH_TRANSPORT` | `cookie` | Refresh token HttpOnly + cookie CSRF |
| `AUTH_COOKIE_SAMESITE` | `lax` | Cukup untuk `localhost`/`127.0.0.1` (same-site) |
| `AUTH_COOKIE_SECURE` | `false` (`APP_ENV=development`), `true` di luar development | `SameSite=None` hanya boleh dengan `Secure=true` |
| `AUTH_COOKIE_DOMAIN` | kosong | Set hanya bila lintas subdomain; mis. `.ft.ac.id` |
| Path cookie | `simpul_refresh`: `/api/v1/auth`; `simpul_csrf`: `/` | Refresh token hanya dikirim ke endpoint auth; cookie CSRF dapat dibaca frontend pada `/` untuk refresh & logout |

Aturan frontend:

- Set `credentials: "include"` (`fetch`) atau `withCredentials: true` (XHR/axios) pada semua request.
- Baca cookie `simpul_csrf` (non-HttpOnly) dan kirim nilainya di header `X-CSRF-Token` untuk
  `POST /auth/refresh` dan `POST /auth/logout` bila cookie `simpul_refresh` ada.
- `simpul_refresh` ber-`HttpOnly`; **tidak** boleh dibaca JS. Access token dikirim di header
  `Authorization: Bearer <access_token>`, disimpan di memori frontend, TTL 15 menit.
- Bila frontend dipindah ke origin/host lain (lintas situs), ubah `CORS_ORIGINS`, lalu set
  `AUTH_COOKIE_SAMESITE=none`, `AUTH_COOKIE_SECURE=true`, dan `AUTH_COOKIE_DOMAIN` yang sesuai;
  HTTPS wajib. Jangan memakai wildcard `*` bersama `allow_credentials=true`.
- Server dijalankan dengan `--no-access-log` agar IP pelapor tidak masuk log uvicorn.

---

## 2. Alur autentikasi

1. `POST /auth/login` dengan `{"identifier": "<nim_nip atau email>", "password": "..."}`.
   Sukses: `200` → `{"access_token", "token_type": "bearer", "expires_in": 900}`;
   cookie `simpul_refresh` + `simpul_csrf` diset (mode `cookie`).
2. Simpan `access_token` di memori, lampirkan `Authorization: Bearer <access_token>` pada endpoint
   terlindungi. `GET /auth/me` mengembalikan `user`, `roles`, `permissions` aktif.
3. Saat access token kedaluwarsa (401), panggil `POST /auth/refresh` dengan `credentials: "include"`
   dan header `X-CSRF-Token`; token lama dicabut (rotasi). Pemakaian ulang token lama membatalkan
   seluruh family refresh → 401.
4. `POST /auth/logout` mencabut refresh token dan menghapus kedua cookie (butuh `X-CSRF-Token`).

Batasan: login gagal 5x / 900 detik per akun → 429 (kunci 900 detik); 20x / 60 detik per IP → 429.
Kredensial salah dan akun tidak ditemukan mengembalikan 401 identik (`Autentikasi diperlukan.`).
Mode alternatif `AUTH_REFRESH_TRANSPORT=body`: refresh token dan `csrf_token` dikirim di body JSON,
tanpa cookie; endpoint `/auth/refresh` memakai `{"refresh_token": "..."}`, `/auth/logout` sama.

---

## 3. Format error dan semua kode error

Semua kegagalan memakai satu bentuk; detail internal tidak pernah dikirim ke klien.

```json
{
  "error": {
    "code": "http_403",
    "message": "Akses ditolak.",
    "request_id": "01234567-89ab-cdef-0123-456789abcdef",
    "details": [{"field": "rating", "message": "Nilai tidak valid."}]
  }
}
```

Header `X-Request-ID` selalu sama dengan `error.request_id`. `details` hanya ada pada 422 validasi.

| HTTP | `error.code` | `error.message` | Makna umum |
| --- | --- | --- | --- |
| 400 | `http_400` | `Permintaan tidak valid.` | Permintaan tidak dapat diproses (didefinisikan untuk handler generik) |
| 401 | `http_401` | `Autentikasi diperlukan.` | Token/CSRF/PIN tidak valid, sesi habis, atau perlu login |
| 403 | `http_403` | `Akses ditolak.` | Peran/penugasan tidak memenuhi, CSRF salah,RAHASIA/sensitif terlarang |
| 404 | `http_404` | `Data tidak ditemukan.` | Tiket, laporan, berkas, mediasi, konten, atau notifikasi tidak ada |
| 409 | `http_409` | `Permintaan bertentangan dengan data saat ini.` | Transisi status terlarang, duplikasi, mediasi/kategori bertentangan |
| 413 | `http_413` | `Ukuran berkas terlalu besar.` | Bukti melebihi 20 MB/file |
| 422 | `validation_error` (body/query) atau `http_422` (logika) | `Permintaan tidak valid.` | Field invalid, kategori/urgensi salah, paginasi invalid, EXIF/mIME ditolak, dll. |
| 429 | `http_429` | `Terlalu banyak permintaan.` | Rate limit login, pembuatan laporan, pelacakan, atau kunci akun |
| 500 | `internal_error` | `Terjadi kesalahan internal.` | Kesalahan tak tertangani |
| 503 | `http_503` | `Layanan sementara tidak tersedia.` | Database/konfigurasi enkripsi/pelacakan belum tersedia |

Setiap operasi di `/openapi.json` mendokumentasikan kode error yang mungkin muncul beserta
contoh `ErrorResponse`-nya.

---

## 4. Konvensi umum, paginasi, dan filter

- Format tanggal: ISO 8601 UTC (`2026-12-24T10:05:00Z`). Parameter `date_from`/`date_to` dan
  `incident_at`/`scheduled_at` menerima datetime ISO 8601; `due_date` menerima `YYYY-MM-DD`.
- ID entitas (`user_id`, `report_id`, `file_id`, `mediation_id`, `notification_id`, ...): UUID.
  UUID tidak valid → 422. Nomor tiket: `SFT-` + 24 hex kapital, mis. `SFT-7F3A9C12E4B056D8`.
- **Semua daftar mengembalikan array JSON langsung**, bukan objek `{items, total}`. Tidak ada
  `total_count`; untuk mengecek akhir halaman, bila panjang hasil `< limit` berarti habis.
- Paginasi memakai `offset` (default `0`, `>= 0`) dan `limit`:

| Endpoint | `offset` | `limit` default | `limit` maks |
| --- | --- | --- | --- |
| `GET /users` | 0 | 100 | 500 |
| `GET /simpul/staff/reports` | 0 | 50 | 200 |
| `GET /simpul/mediations` | 0 | 50 | 200 |
| `GET /notifications` | 0 | 50 | 200 |

  Di luar rentang → 422 (`http_422`). Endpoint daftar lain (`/reports/mine`, `/aspirations/mine`,
  `/staff/aspirations`, `/mediations/agreements/monitoring`, `/content`) tidak berpaginasi.
- Filter tersedia:
  - `GET /simpul/staff/reports`: `status`, `category_code`, `urgency`, `date_from`, `date_to`,
    `offset`, `limit`.
  - `GET /simpul/mediations`: `status`, `offset`, `limit`.
  - `GET /simpul/staff/aspirations`: `status`.
  - `GET /simpul/mediations/agreements/monitoring`: `overdue_only` (default `true`).
  - `GET /notifications`: `unread_only` (default `false`), `offset`, `limit`.
- Header khusus:
  - `X-Track-Token`: token sesi pelacakan 30 menit dari `POST /simpul/reports/track`; dipakai
    untuk detail, pesan, tambah bukti, batal, mediasi, dan feedback pelapor anonim.
  - `X-Report-PIN`: PIN 6 digit; dipakai untuk unduh bukti dan feedback saat tanpa sesi/akun.
  - `X-CSRF-Token`: nilai cookie `simpul_csrf` pada `/auth/refresh` dan `/auth/logout`.

---

## 5. Nilai enum

### Mode identitas (`identity_mode` saat `POST /simpul/reports`)

| Nilai | Arti | Identitas pelapor disimpan | Catatan |
| --- | --- | --- | --- |
| `TERBUKA` | Terbuka | Ya (`reporter_id`, butuh Bearer) | Terlihat petugas yang menangani |
| `RAHASIA` | Rahasia | Ya (`reporter_id`, butuh Bearer) | Identitas pelapor disembunyikan dari detail petugas; hanya berwenang/audit |
| `ANONIM` | Anonim | **Tidak** (`reporter_id=None`, `uploaded_by=None`, IP hanya HMAC di memori) | Tidak butuh Bearer; PIN satu-satunya kunci akses |

### Peran (`RoleCode`) dan izin (`GET /auth/me` → `permissions`)

| Peran | Izin |
| --- | --- |
| `mahasiswa` | `reports:create`, `reports:read_own`, `aspirations:create`, `feedback:create` |
| `admin_simpul` | `reports:read`, `reports:verify`, `reports:assign`, `aspirations:read`, `mediations:read` |
| `petugas_simpul` | `reports:read_assigned`, `reports:update_assigned`, `reports:message_assigned`, `mediations:manage_assigned` |
| `satgas_ppkpt` | `reports:read_sensitive_assigned`, `reports:update_sensitive_assigned`, `reports:assign_sensitive` |
| `pimpinan` | `dashboard:read` |
| `auditor` | `dashboard:read`, `audit:read` |
| `super_admin` | `users:read`, `users:write`, `users:import`, `roles:assign`, `audit:read` |

Satu akun dapat memegang beberapa peran; izin digabung (union).

### Status laporan (`ReportStatus`) dan transisi yang diizinkan

`diajukan` → `diverifikasi` | `ditolak`
`diverifikasi` → `ditugaskan` | `ditolak`
`ditugaskan` → `dalam_penanganan`
`dalam_penanganan` → `menunggu_pelapor` | `selesai`
`menunggu_pelapor` → `dalam_penanganan` | `selesai`
`selesai` → `ditutup`
`ditolak`, `ditutup`, `dibatalkan` → terminal (tidak ada transisi)

`DITERIMA` pada feed/UI dipetakan ke `diajukan`. Pembatalan oleh pelapor
(`POST /reports/{ticket_no}/cancel`) hanya saat `diajukan` → `dibatalkan`.
Transisi lain → 409. Status `ditolak` wajib disertai alasan (`note`).

### Kategori laporan (dari `GET /simpul/report-categories`)

| `code` | Nama | `is_sensitive` | `allow_anonymous` | `allow_mediation` |
| --- | --- | --- | --- | --- |
| `kekerasan` | Kekerasan | `true` | `true` | `false` |
| `perundungan` | Perundungan | `true` | `true` | `false` |
| `diskriminasi` | Diskriminasi | `true` | `true` | `false` |
| `akademik` | Akademik | `false` | `true` | `true` |
| `fasilitas` | Fasilitas | `false` | `true` | `true` |
| `administrasi` | Administrasi | `false` | `true` | `true` |
| `layanan` | Layanan | `false` | `true` | `true` |
| `lainnya` | Lainnya | `false` | `true` | `true` |

`urgency`: `rendah`, `normal`, `tinggi` (default `normal`). `contact_pref`: bebas teks
(mis. `email`, `telepon` — tidak ada nomor kontak rekaan di sistem).

### Enum lain

- `MediationStatus`: `diajukan`, `dijadwalkan`, `berlangsung`, `selesai`, `dibatalkan`, `ditolak`.
- `MediationAgreementStatus`: `aktif`, `terpenuhi`, `terlambat`, `dibatalkan`.
- `AspirationStatus`: `diajukan`, `ditinjau`, `ditanggapi`, `ditutup`.
- `Feedback`: `rating` integer 1–5, `UNIQUE(report_id)`, hanya untuk laporan `selesai`, sekali per laporan.
- `Notification.type`: `status_changed`, `new_message`, `assignment`, `mediation_scheduled`,
  `response_target_breach`. Template tetap generik, **tanpa** nomor tiket, uraian, lokasi, atau nama.
- Halaman konten (`GET /simpul/content`): `panduan`, `hak_korban`, `prosedur`,
  `kontak_pendampingan`. Tersedia teks bawaan resmi SIMPUL FT; admin dapat mengubahnya lewat
  `PUT /simpul/staff/content/{code}`.

---

## 6. Aturan unggah dan unduh berkas bukti

Unggah: `POST /simpul/reports` (field `evidence`, `multipart/form-data`) dan
`POST /simpul/reports/{ticket_no}/evidence` (field `evidence`).

- Format: **hanya** `image/jpeg`, `image/png`, `image/webp`, dikenali dari **magic bytes**,
  bukan ekstensi. Ekstensi/ MIME lain, berkas kosong, atau berkas rusak → 422.
- Ukuran: maks `20 MB` per berkas (413 bila lebih); maks `5` berkas per request (422).
- Pemrosesan: metadata/EXIF dibuang (re-encode gambar), disimpan dengan nama acak di folder privat
  `EVIDENCE_STORAGE_DIR` (default `backend/var/evidence`, di luar web root), tidak pernah
  disajikan sebagai static file. Hook `MALWARE_SCAN_COMMAND` opsional (mis. `clamscan --no-summary -`);
  terdeteksi malware → 422.
- Mode `ANONIM`: `uploaded_by=None`; identitas tidak dikaitkan ke berkas.

Unduh: `GET /simpul/reports/{ticket_no}/evidence/{file_id}`.

- Autentikasi salah satu: `X-Report-PIN` yang benar, **atau** Bearer dengan peran:
  - Laporan **sensitif**: hanya `satgas_ppkpt`, `super_admin`, `auditor` (admin/petugas ditolak 403).
  - Laporan **non-sensitif**: `admin_simpul`, `satgas_ppkpt`, `super_admin`, `auditor`,
    atau `petugas_simpul` yang ditugaskan pada laporan itu.
- Respons: biner dengan `Content-Type` asli, `Content-Disposition: attachment`,
  `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.
- Setiap unduh laporan sensitif dicatat di audit `report.evidence.download` tanpa IP/PIN/identitas anonim.

---

## 7. Daftar endpoint per peran

Singkatan akses: **Publik** (tanpa login), **Opsional** (anonim dengan `X-Track-Token`/`X-Report-PIN`
atau Bearer), **Login** (Bearer), serta peran tertentu. Semua path diawali `/api/v1`.

### Health & Autentikasi

| Method | Path | Akses | Ringkasan |
| --- | --- | --- | --- |
| GET | `/health` | Publik | Status layanan dan koneksi database |
| POST | `/auth/login` | Publik | Login, set cookie refresh+CSRF |
| POST | `/auth/refresh` | Publik + cookie/CSRF (atau body) | Rotasi refresh token |
| POST | `/auth/logout` | Publik + cookie/CSRF (atau body) | Cabut refresh token, hapus cookie |
| GET | `/auth/me` | Login (semua peran) | Identitas, peran, izin aktif |
| POST | `/auth/change-password` | Login (semua peran) | Ganti kata sandi akun sendiri (verifikasi sandi lama, Argon2) |

### Pengguna (`/users`)

| Method | Path | Akses | Ringkasan |
| --- | --- | --- | --- |
| GET | `/users` | `super_admin` | Daftar akun (`offset`, `limit`) |
| POST | `/users` | `super_admin` | Buat akun |
| POST | `/users/import` | `super_admin` | Impor mahasiswa dari `csv_content` |
| GET | `/users/{user_id}` | `super_admin` | Detail akun |
| PATCH | `/users/{user_id}` | `super_admin` | Ubah nama/email/peran/nonaktifkan |

### SIMPUL — Pelapor & Publik

| Method | Path | Akses | Ringkasan |
| --- | --- | --- | --- |
| GET | `/simpul/status` | Publik | Status modul |
| GET | `/simpul/report-categories` | Publik | Kategori + aturan sensitif/mediasi/anonim |
| POST | `/simpul/reports` | Opsional (`ANONIM` tanpa login; `TERBUKA`/`RAHASIA` butuh login) | Buat laporan + bukti; kembalikan tiket & PIN sekali tampil |
| POST | `/simpul/reports/track` | Publik (throttle) | Tukar tiket+PIN → `track_session_token` (TTL 1800 dtk) |
| GET | `/simpul/reports/mine` | Login (`mahasiswa` / pemilik) | Daftar laporan milik akun |
| GET | `/simpul/reports/{ticket_no}` | Opsional (owner / `X-Track-Token`) | Detail, linimasa, pesan |
| POST | `/simpul/reports/{ticket_no}/messages` | Opsional (owner / `X-Track-Token`) | Kirim pesan pelapor |
| POST | `/simpul/reports/{ticket_no}/evidence` | Opsional (owner / `X-Track-Token`) | Tambah bukti (maks 5/file, 20 MB/file) |
| POST | `/simpul/reports/{ticket_no}/cancel` | Opsional (owner / `X-Track-Token`) | Batalkan saat `diajukan` |
| GET | `/simpul/reports/{ticket_no}/evidence/{file_id}` | Opsional (`X-Report-PIN` / peran) | Unduh bukti |
| POST | `/simpul/reports/{ticket_no}/feedback` | Opsional (owner / `X-Report-PIN` / `X-Track-Token`) | Penilaian 1–5 + komentar (hanya `selesai`, sekali) |

### SIMPUL — Staff

| Method | Path | Akses | Ringkasan |
| --- | --- | --- | --- |
| GET | `/simpul/staff/reports` | `admin_simpul`, `satgas_ppkpt`, `petugas_simpul`, `super_admin`, `auditor` (cakupan peran/penugasan) | Antrean laporan + filter + paginasi (menyertakan `location` dan `reporter_name` khusus `TERBUKA`) |
| GET | `/simpul/staff/reports/{report_id}` | Petugas berwenang/penugasan | Detail petugas termasuk `timeline`, `messages`, dan `reporter_name` khusus `TERBUKA` (`RAHASIA` menyembunyikan `reporter_id` dan nama) |
| GET | `/simpul/staff/officers` | `admin_simpul`, `satgas_ppkpt`, `super_admin` | Daftar petugas aktif untuk dropdown penugasan & mediator |
| PATCH | `/simpul/staff/reports/{report_id}/status` | Verifikator/petugas/satgas sesuai status & sensitivitas | Ubah status sesuai state machine |
| PATCH | `/simpul/staff/reports/{report_id}/category?category_code=` | `admin_simpul`, `satgas_ppkpt`, `super_admin` | Ubah kategori; bila menjadi sensitif, mediasi berjalan dibatalkan |
| POST | `/simpul/staff/reports/{report_id}/messages` | Petugas bertugas / admin / satgas / super_admin | Pesan ke pelapor |
| POST | `/simpul/staff/reports/{report_id}/assignments` | `admin_simpul`, `satgas_ppkpt`, `super_admin` | Tugaskan petugas (sensitif hanya `satgas_ppkpt`) |

### SIMPUL — Mediasi

| Method | Path | Akses | Ringkasan |
| --- | --- | --- | --- |
| POST | `/simpul/reports/{ticket_no}/mediation` | Opsional (owner / `X-Track-Token`) | Ajukan mediasi (hanya kategori `allow_mediation=true`, non-sensitif) |
| GET | `/simpul/mediations` | `admin_simpul`, `petugas_simpul`, `super_admin`, `auditor` | Daftar mediasi + filter `status` + paginasi |
| GET | `/simpul/mediations/agreements/monitoring` | Peran mediasi | Monitoring tenggat kesepakatan (`overdue_only`) |
| GET | `/simpul/mediations/{mediation_id}` | Peran mediasi (sesuai cakupan) | Detail mediasi + kesepakatan |
| PATCH | `/simpul/mediations/{mediation_id}/schedule` | `admin_simpul`, `super_admin`, petugas bertugas | Jadwal + `mediator_id` |
| PATCH | `/simpul/mediations/{mediation_id}/result` | `admin_simpul`, `petugas_simpul`, `super_admin` | Hasil/status mediasi |
| POST | `/simpul/mediations/{mediation_id}/agreements` | `admin_simpul`, `petugas_simpul`, `super_admin` | Catat kesepakatan + `due_date` |
| PATCH | `/simpul/mediations/{mediation_id}/agreements/{agreement_id}` | `admin_simpul`, `petugas_simpul`, `super_admin` | Ubah status kesepakatan |

### SIMPUL — Aspirasi, Dashboard, Konten, Notifikasi

| Method | Path | Akses | Ringkasan |
| --- | --- | --- | --- |
| POST | `/simpul/aspirations` | Login (`mahasiswa` / semua akun aktif sesuai layanan) | Kirim aspirasi non-pengaduan |
| GET | `/simpul/aspirations/mine` | Login | Aspirasi milik sendiri |
| GET | `/simpul/staff/aspirations` | `admin_simpul`, `super_admin`, `auditor` | Daftar aspirasi + filter `status` |
| PATCH | `/simpul/staff/aspirations/{aspiration_id}` | `admin_simpul`, `super_admin` | Tanggapi aspirasi |
| GET | `/simpul/dashboard` | `admin_simpul`, `satgas_ppkpt`, `pimpinan`, `auditor`, `super_admin` | Agregat statistik |
| GET | `/simpul/dashboard/export.csv` | Sama seperti dashboard | Ekspor CSV agregat |
| GET | `/simpul/content` | Publik | Semua halaman konten |
| GET | `/simpul/content/{code}` | Publik | Detail halaman konten |
| PUT | `/simpul/staff/content/{code}` | `admin_simpul`, `super_admin` | Ubah judul/isi konten |
| GET | `/notifications` | Login | Notifikasi milik akun (`unread_only`, `offset`, `limit`) |
| GET | `/notifications/unread-count` | Login | `{"unread_count": <int>}` |
| PATCH | `/notifications/{notification_id}/read` | Login (pemilik) | Tandai dibaca |

---

## 8. Aturan privasi yang wajib dipertahankan frontend

- **`ANONIM`**: jangan mengirim header identitas pengguna; simpan tiket + PIN di perangkat pengguna
  (atau minta user menyimpannya), gunakan `X-Track-Token` untuk sesi 30 menit.
- **`RAHASIA`**: UI petugas tidak boleh menampilkan identitas pelapor; akses pembukaan diaudit.
- **Sensitif**: `admin_simpul` dan `petugas_simpul` tidak boleh melihat detail kasus/bukti sensitif;
  hanya `satgas_ppkpt`, `super_admin`, `auditor` (atau tiket+PIN untuk bukti).
- **Dashboard**: kategori sensitif digabung menjadi `SENSITIVE_AGGREGATE`. Bila total sensitif `< 5`,
  total, status, tren, dan persentase **juga disembunyikan** agar tidak bocor lewat selisih.
  Jangan menampilkan angka `0` atau mengisi angka yang disembunyikan di frontend.
- **Notifikasi**: teks bersifat generik; jangan menyisipkan nomor tiket, uraian, lokasi, atau nama.
- Pengecekan target respons (sensitif `1 x 24 jam`, lainnya `3 hari kerja`) berjalan via CLI cron
  terpisah: `python -m app.modules.notifications.check_response_targets`.

---

## 9. Contoh alur lengkap: laporan ANONIM sampai selesai

Variabel contoh: `BASE=http://127.0.0.1:8000/api/v1`. Ganti `TICKET`, `PIN`, `TOKEN`, `FILE_ID`,
`REPORT_ID`, `MEDIATION_ID`, dan `OFFICER_ID` dengan nilai dari respons sebelumnya.

### Langkah 1 — Buat laporan anonim tanpa Bearer

```bash
curl -X POST "$BASE/simpul/reports" \
  -F "category_code=akademik" \
  -F "identity_mode=ANONIM" \
  -F "description=Penilaian tidak adil pada ujian akhir." \
  -F "location=Gedung A, Ruang 301" \
  -F "incident_at=2026-12-24T10:00:00Z" \
  -F "contact_pref=email" \
  -F "urgency=normal" \
  -F "evidence=@bukti.jpg;type=image/jpeg"
```

`201`:

```json
{
  "ticket_no": "SFT-7F3A9C12E4B056D8",
  "access_pin": "482913",
  "identity_mode": "ANONIM",
  "status": "diajukan",
  "created_at": "2026-12-24T10:05:00Z"
}
```

PIN hanya tampil sekali. Simpan tiket + PIN; 5 percobaan salah / 900 detik memicu 429.

### Langkah 2 — Lacak tiket dengan PIN

```bash
curl -X POST "$BASE/simpul/reports/track" \
  -H "Content-Type: application/json" \
  -d '{"ticket_no":"SFT-7F3A9C12E4B056D8","access_pin":"482913"}'
```

`200` berisi detail laporan + `track_session_token` + `track_session_expires_in: 1800`.
Simpan token di `X-Track-Token` untuk langkah berikutnya.

### Langkah 3 — Detail, pesan, tambah bukti, unduh bukti

```bash
curl "$BASE/simpul/reports/SFT-7F3A9C12E4B056D8" -H "X-Track-Token: $TOKEN"

curl -X POST "$BASE/simpul/reports/SFT-7F3A9C12E4B056D8/messages" \
  -H "X-Track-Token: $TOKEN" -H "Content-Type: application/json" \
  -d '{"body":"Saya dapat memberikan keterangan tambahan."}'

curl -X POST "$BASE/simpul/reports/SFT-7F3A9C12E4B056D8/evidence" \
  -H "X-Track-Token: $TOKEN" -F "evidence=@tambahan.png;type=image/png"

curl "$BASE/simpul/reports/SFT-7F3A9C12E4B056D8/evidence/$FILE_ID" \
  -H "X-Report-PIN: 482913" --output bukti-unduhan.png
```

### Langkah 4 — Ajukan mediasi (kategori `akademik` mengizinkan)

```bash
curl -X POST "$BASE/simpul/reports/SFT-7F3A9C12E4B056D8/mediation" \
  -H "X-Track-Token: $TOKEN" -H "Content-Type: application/json" \
  -d '{"note":"Mohon mediasi dengan pimpinan prodi."}'
```

`200` → objek mediasi `status: diajukan`. Kategori sensitif (`kekerasan`, `perundungan`,
`diskriminasi`) menolak mediasi dengan 409/422.

### Langkah 5 — Penanganan oleh staff (Bearer admin/petugas)

Login sebagai `admin_simpul`, lalu jalankan berurutan sesuai state machine:

```bash
# admin_simpul: diverifikasi
curl -X PATCH "$BASE/simpul/staff/reports/$REPORT_ID/status" \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"to_status":"diverifikasi","note":"Bukti dapat diverifikasi."}'

# admin_simpul: tugaskan petugas
curl -X POST "$BASE/simpul/staff/reports/$REPORT_ID/assignments" \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"officer_id":"00000000-0000-0000-0000-000000000003","note":"Tindak lanjuti."}'

# petugas bertugas: ditugaskan -> dalam_penanganan -> selesai
curl -X PATCH "$BASE/simpul/staff/reports/$REPORT_ID/status" \
  -H "Authorization: Bearer $OFFICER_TOKEN" -H "Content-Type: application/json" \
  -d '{"to_status":"dalam_penanganan","note":"Sedang ditindaklanjuti."}'

curl -X PATCH "$BASE/simpul/staff/reports/$REPORT_ID/status" \
  -H "Authorization: Bearer $OFFICER_TOKEN" -H "Content-Type: application/json" \
  -d '{"to_status":"selesai","note":"Penanganan selesai."}'

# admin/petugas: jadwalkan mediasi + catat kesepakatan
curl -X PATCH "$BASE/simpul/mediations/$MEDIATION_ID/schedule" \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"mediator_id":"00000000-0000-0000-0000-000000000003","scheduled_at":"2026-12-27T14:00:00Z","place":"Ruang Rapat Dekanat"}'

curl -X POST "$BASE/simpul/mediations/$MEDIATION_ID/agreements" \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"content":"Tindak lanjut sesuai prosedur.", "due_date":"2026-12-31"}'
```

Setiap perubahan/status/pesan memicu notifikasi generik untuk pihak terkait
(`GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/{id}/read`).

### Langkah 6 — Penilaian setelah `selesai` (anonim via PIN)

```bash
curl -X POST "$BASE/simpul/reports/SFT-7F3A9C12E4B056D8/feedback" \
  -H "X-Report-PIN: 482913" -H "Content-Type: application/json" \
  -d '{"rating":5,"comment":"Penanganan jelas dan tepat waktu."}'
```

`201` → `FeedbackRead`. Penilaian kedua untuk tiket sama → 409.

---

## 10. Koleksi Postman dan data demo

- Postman: impor [`postman/SIMPUL-FT.postman_collection.json`](../postman/SIMPUL-FT.postman_collection.json)
  + [`postman/SIMPUL-FT.postman_environment.json`](../postman/SIMPUL-FT.postman_environment.json).
  Variabel `baseUrl`, `accessToken`, `ticketNo`, `accessPin`, `trackToken`, `reportId`,
  `officerId`, `mediationId`, `notificationId`, `csrfToken` diisi otomatis oleh test script.
  Jalankan folder `01 Alur cepat (ANONIM → selesai)` berurutan, lalu folder lain sesuai peran.
- Data demo palsu (development **saja**):
  `cd backend; python -m app.db.seed_demo` — membuat akun uji tambahan + laporan/aspirasi/mediasi
  fiktif dengan teks jelas-jelas contoh, tanpa data asli mahasiswa dan tanpa nomor kontak rekaan.
  Skrip menolak berjalan bila `APP_ENV != development` atau bila `DEV_SEED_PASSWORD` belum diatur.
  Lihat detail di [README.md](../README.md).

Panduan instalasi, migrasi, seed, dan verifikasi ada di [README.md](../README.md).
