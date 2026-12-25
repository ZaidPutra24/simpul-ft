# ERD — SIMPUL FT

Disusun untuk Zaid · Versi 1.0 (draf) · 21 Desember 2026

Semua tabel memakai `id` UUID sebagai PK serta `created_at` dan `updated_at`. Diagram sumber hanya memuat relasi inti; kamus data berikut berisi tabel SIMPUL FT dan entitas umum pendukung.

## 1. Akun dan umum

| Tabel | Kolom penting |
| --- | --- |
| users | nim_nip (unik), name, email (unik), password_hash, prodi_id FK, is_active |
| roles | code (unik), name |
| user_roles | user_id FK, role_id FK |
| study_programs | code, name |
| files | storage_key, original_name, mime_type, size, uploaded_by FK null |
| feedbacks | service, report_id FK null, user_id FK null, rating 1–5, comment |
| audit_logs | actor_id FK null, action, entity, entity_id, metadata |

## 2. SIMPUL FT

| Tabel | Kolom penting |
| --- | --- |
| report_categories | code, name, is_sensitive, allow_anonymous, allow_mediation |
| reports | ticket_no (unik), category_id FK, identity_mode, reporter_id FK null, access_pin_hash, description, location, incident_at, related_party, contact_pref, status, urgency, first_response_at, closed_at |
| report_attachments | report_id FK, file_id FK |
| report_assignments | report_id FK, officer_id FK, assigned_by FK, assigned_at, ended_at |
| report_status_history | report_id FK, from_status, to_status, actor_id FK null, note |
| report_messages | report_id FK, sender_id FK null, sender_type, body, is_internal |
| mediations | report_id FK, mediator_id FK, scheduled_at, place, status, result_note |
| mediation_agreements | mediation_id FK, content, due_date, status |
| aspirations | user_id FK, topic, content, status, response |

Untuk mode ANONIM, `reporter_id` selalu NULL. Untuk mode RAHASIA, `reporter_id` terisi tetapi hanya dikirim API kepada petugas berwenang.

## 3. Catatan rancangan

- Perubahan skema dilakukan melalui migrasi Alembic.
- Implementasi MySQL memakai UUID `CHAR(36)`, waktu UTC, InnoDB, `utf8mb4`, dan collation `utf8mb4_unicode_ci`.
- `feedbacks` tidak memiliki `clearance_id`; kolom itu menunggu modul perpustakaan.
- Role code: `mahasiswa`, `admin_simpul`, `petugas_simpul`, `satgas_ppkpt`, `pimpinan`, `auditor`, `super_admin`.
- Identity mode: `TERBUKA`, `RAHASIA`, `ANONIM`. Untuk `ANONIM`, database memastikan `reporter_id IS NULL`.
- Status laporan: `diajukan`, `diverifikasi`, `ditolak`, `ditugaskan`, `dalam_penanganan`, `menunggu_pelapor`, `selesai`, `ditutup`.
- Status mediasi: `diajukan`, `dijadwalkan`, `berlangsung`, `selesai`, `dibatalkan`, `ditolak`.
- Status perjanjian: `aktif`, `terpenuhi`, `terlambat`, `dibatalkan`. Status aspirasi: `diajukan`, `ditinjau`, `ditanggapi`, `ditutup`.
- Seed kategori berisi Kekerasan, Perundungan, Diskriminasi, Akademik, Fasilitas, Administrasi, Layanan, dan Lainnya. Tiga kategori pertama sensitif dan tidak dapat dimediasi; semua kategori seed mengizinkan anonim.
- Kolom laporan `description` dan `related_party` disimpan sebagai ciphertext AES-GCM untuk semua kategori. Payload menyimpan versi dan key ID. `ENCRYPTION_KEYS` menyimpan keyring Base64 32-byte; `ENCRYPTION_ACTIVE_KEY_ID` menentukan key tulis. Key lama harus dipertahankan selama masih ada ciphertext dengan key tersebut.
- Akun uji sintetis hanya dibuat pada `APP_ENV=development` memakai password dari environment dan hash Argon2.
