# SIMPUL FT — Backend

Backend REST API untuk SIMPUL FT. KALIBRASI FT belum dibuat. Jalankan API dan MySQL langsung di mesin lokal.

## Persyaratan

- Python 3.12
- MySQL 8.4 (atau 8.0.16+) dengan database `simpul`; MySQL 8.0.16+ diperlukan agar CHECK constraint ditegakkan
- Database MySQL terpisah bernama `simpul_test` untuk tes integrasi

## 1. Siapkan MySQL lokal dan akun aplikasi

Jalankan MySQL Server lokal, lalu buka MySQL client sebagai administrator:

```powershell
mysql --user=root --password
```

Di prompt MySQL, dari direktori root proyek jalankan:

```sql
SOURCE backend/scripts/create_databases.sql;
```

Database dibuat memakai `utf8mb4`, collation `utf8mb4_unicode_ci`; tabel aplikasi
menggunakan InnoDB. Buat akun khusus aplikasi dengan hak hanya pada dua database tersebut.
Pilih password lokal yang kuat dan simpan hanya di `.env`:

```sql
CREATE USER 'simpul_app'@'localhost' IDENTIFIED BY 'GANTI_DENGAN_PASSWORD_LOKAL';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES
  ON simpul.* TO 'simpul_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES
  ON simpul_test.* TO 'simpul_app'@'localhost';
```

Hak DDL dibatasi pada database SIMPUL karena Alembic perlu membuat dan menurunkan skema.
Jangan gunakan akun root untuk menjalankan aplikasi.

## 2. Konfigurasi environment

Dari direktori root proyek, buat konfigurasi lokal:

```powershell
Copy-Item .env.example .env
```

Ganti `CHANGE_ME` pada `DATABASE_URL` dan `TEST_DATABASE_URL` dengan password akun MySQL
di atas. Pastikan database tes tetap bernama `simpul_test`; konfigurasi tes menolak database
lain untuk mencegah tes berjalan pada database aplikasi. Jangan commit `.env`.

Set `JWT_SECRET_KEY` (minimal 32 karakter, acak, lokal). Default auth: refresh token di cookie
`httpOnly` + CSRF (`AUTH_REFRESH_TRANSPORT=cookie`); mode alternatif `body` ada di `.env.example`.
Lihat detail pemakaian frontend di [docs/API.md](docs/API.md).

Laporan menggunakan AES-GCM di lapisan SQLAlchemy. Buat key lokal 32-byte:

```powershell
python -c "import base64,secrets; print(base64.b64encode(secrets.token_bytes(32)).decode())"
```

Masukkan hasilnya ke `.env`, misalnya `ENCRYPTION_KEYS={"dev-v1":"<BASE64_KEY>"}`, lalu
set `ENCRYPTION_ACTIVE_KEY_ID=dev-v1`. Jangan gunakan key contoh bersama atau commit nilai
key. Untuk rotasi, tambahkan key baru ke keyring dan jadikan ID-nya aktif; pertahankan key
lama agar ciphertext yang sudah ada tetap dapat dibaca.

Bukti laporan disimpan di folder privat `EVIDENCE_STORAGE_DIR` (default `backend/var/evidence`,
di luar web root). Atur `MALWARE_SCAN_COMMAND` ke pemindai malware yang membaca stdin
(contoh `clamscan --no-summary -`) di environment produksi. Server dijalankan dengan
`--no-access-log` agar alamat IP tidak masuk log uvicorn; lihat detail endpoint di
[docs/API.md](docs/API.md).

## 3. Buat virtualenv dan pasang dependensi terkunci

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

## 4. Migrasikan skema, seed, dan jalankan API

```powershell
python -m alembic upgrade head
python -m app.db.seed
python -m uvicorn app.main:app --reload --no-access-log
```

Alternatif skrip PowerShell: `.\scripts\migrate.ps1`, lalu seed, lalu `.\scripts\run_server.ps1`.

Seed reference aman dijalankan berulang. Akun uji sintetis hanya dibuat ketika
`APP_ENV=development` dan `DEV_SEED_PASSWORD` tersedia di `.env`; semua akun memakai
password tersebut yang disimpan sebagai hash Argon2. Seed akun ditolak di environment lain.

API tersedia di `http://127.0.0.1:8000`. Health check API dan database:

- `GET http://127.0.0.1:8000/api/v1/health`
- Swagger UI: `http://127.0.0.1:8000/docs`

`/api/v1/health` harus mengembalikan `{"status":"ok","database":"ok"}`. Kontrak API:
[docs/API.md](docs/API.md).

## 4b. Jadwalkan pengecekan target respons (Tahap 10)

Pengecekan target respons awal (sensitif `1 x 24 jam`, lainnya `3 hari kerja`) berjalan
terpisah dari proses API lewat cron / Task Scheduler, misalnya tiap 15 menit:

```powershell
Set-Location backend
python -m app.modules.notifications.check_response_targets
```

Contoh entri cron (Linux): `backend/cron/simpul-response-targets.cron`. Ganti path dan
lokasi log sesuai deployment. Notifikasi pelanggaran dikirim sekali per laporan tanpa
detail kasus. Konten panduan, hak korban, prosedur, dan kontak pendampingan awalnya
berupa placeholder; isi dan terbitkan teks resmi melalui
`PUT /api/v1/simpul/staff/content/{code}` oleh admin.

## 5. Jalankan tes dan pemeriksaan

Pastikan MySQL lokal aktif dan akun aplikasi dapat mengakses `simpul_test`.

```powershell
.\scripts\test.ps1
python -m ruff check app tests alembic
python -m ruff format --check app tests alembic
```

Tes menyiapkan migrasi pada `TEST_DATABASE_URL` yang harus menunjuk tepat ke `simpul_test`;
constraint diuji di database itu saja. Log aplikasi adalah JSON dan
hanya mencatat metadata operasional yang diizinkan (request ID, metode, status, durasi,
serta tipe exception); path, body, kredensial, dan isi laporan tidak dicatat.
