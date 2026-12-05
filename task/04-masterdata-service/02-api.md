# 02 — API User & Master Data Service

Semua endpoint **sudah didaftarkan** di `services/masterdata-service/src/modules/*/*.routes.js` dengan middleware akses yang benar
dan merespons `501 NOT_IMPLEMENTED` sampai dikerjakan. Tugasmu mengisi handler-nya, bukan membuat rute baru.

**Konvensi:** JSON `snake_case`; galat `{ "error": { "code", "message", "details", "request_id" } }` (kode di `@arkela/contracts` ERROR_CODES);
paginasi kursor `?cursor=&limit=` (default 20, maks 100); tenant SELALU dari token (`req.tenantId`), tidak pernah dari body.
Endpoint `/internal/*` hanya dapat dipanggil antarlayanan (token layanan) dan tidak diteruskan gateway.

## Ringkasan

| ID | Metode | Path | Akses | Idempotency-Key | Status |
|---|---|---|---|---|---|
| MDS-01 | GET | `/api/v1/tutors` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-02 | POST | `/api/v1/tutors` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-03 | GET | `/api/v1/tutors/:id` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-04 | PATCH | `/api/v1/tutors/:id` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-05 | PATCH | `/api/v1/tutors/:id/status` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-06 | PUT | `/api/v1/tutors/:id/competencies` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-07 | GET | `/api/v1/tutor/profile` | Tentor | - | ⬜ Belum |
| MDS-08 | PUT | `/api/v1/tutors/:id/availabilities` | Tentor, Admin/Manajer | - | ⬜ Belum |
| MDS-09 | GET | `/api/v1/families` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-10 | POST | `/api/v1/families` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-11 | GET | `/api/v1/families/:id` | Owner, Admin/Manajer, Orang Tua | - | ⬜ Belum |
| MDS-12 | POST | `/api/v1/families/:id/addresses` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-13 | POST | `/api/v1/students` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-14 | PATCH | `/api/v1/students/:id` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-15 | GET | `/api/v1/levels` | Semua pengguna tenant | - | ⬜ Belum |
| MDS-16 | GET | `/api/v1/subjects` | Semua pengguna tenant | - | ⬜ Belum |
| MDS-17 | GET | `/api/v1/topics` | Semua pengguna tenant | - | ⬜ Belum |
| MDS-18 | GET | `/api/v1/packages` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-19 | POST | `/api/v1/packages` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-20 | GET | `/public/v1/packages` | Publik | - | ⬜ Belum |
| MDS-21 | POST | `/api/v1/holidays` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-22 | POST | `/api/v1/imports` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-23 | POST | `/api/v1/imports/:id/confirm` | Owner, Admin/Manajer | - | ⬜ Belum |
| MDS-24 | GET | `/internal/tutors/eligible` | Token layanan | - | ⬜ Belum |
| MDS-25 | GET | `/internal/tutors/:id` | Token layanan | - | ⬜ Belum |
| MDS-26 | GET | `/internal/packages/:id` | Token layanan | - | ⬜ Belum |
| MDS-27 | POST | `/internal/families-with-students` | Token layanan | - | ⬜ Belum |
| MDS-28 | GET | `/internal/families/:id/contacts` | Token layanan | - | ⬜ Belum |
| MDS-29 | GET | `/internal/family-addresses/:id` | Token layanan | - | ⬜ Belum |


## MDS-01 — Daftar & filter tentor (status, mapel, jenjang, kecamatan)

`GET /api/v1/tutors` · Modul `tutors` · Akses: Owner, Admin/Manajer

## MDS-02 — Tambah tentor (status pending)

`POST /api/v1/tutors` · Modul `tutors` · Akses: Owner, Admin/Manajer

Buat akun login via Identity /internal/users (role tutor, phone). Nomor rekening & NIK dienkripsi AES-256-GCM.

## MDS-03 — Detail tentor

`GET /api/v1/tutors/:id` · Modul `tutors` · Akses: Owner, Admin/Manajer

## MDS-04 — Ubah profil, tingkatan, area layanan

`PATCH /api/v1/tutors/:id` · Modul `tutors` · Akses: Owner, Admin/Manajer

## MDS-05 — Approve/suspend/block/archive

`PATCH /api/v1/tutors/:id/status` · Modul `tutors` · Akses: Owner, Admin/Manajer

Mesin status 'tutor'. Approve dicek terhadap batas paket max_active_tutors. Terbitkan tutor.status_changed.

## MDS-06 — Atur kompetensi mapel-jenjang

`PUT /api/v1/tutors/:id/competencies` · Modul `tutors` · Akses: Owner, Admin/Manajer

## MDS-07 — Profil diri tentor (PWA)

`GET /api/v1/tutor/profile` · Modul `tutors` · Akses: Tentor

## MDS-08 — Atur ketersediaan mingguan (FR-TTR-04)

`PUT /api/v1/tutors/:id/availabilities` · Modul `tutors` · Akses: Tentor, Admin/Manajer

Tentor hanya boleh mengubah miliknya sendiri.

## MDS-09 — Daftar keluarga

`GET /api/v1/families` · Modul `families` · Akses: Owner, Admin/Manajer

## MDS-10 — Buat keluarga + alamat

`POST /api/v1/families` · Modul `families` · Akses: Owner, Admin/Manajer

Geokode alamat via Google; bila API gagal, izinkan pin manual (SRS Tabel 10.1). Simpan consent (UU PDP).

## MDS-11 — Detail keluarga + anak

`GET /api/v1/families/:id` · Modul `families` · Akses: Owner, Admin/Manajer, Orang Tua

Orang tua hanya keluarganya sendiri (cocokkan parent_user_id dengan req.auth.userId).

## MDS-12 — Tambah alamat keluarga

`POST /api/v1/families/:id/addresses` · Modul `families` · Akses: Owner, Admin/Manajer

## MDS-13 — Tambah siswa

`POST /api/v1/students` · Modul `families` · Akses: Owner, Admin/Manajer

Cek batas paket max_active_students. Terbitkan student.created.

## MDS-14 — Ubah siswa & profil pedagogis

`PATCH /api/v1/students/:id` · Modul `families` · Akses: Owner, Admin/Manajer

## MDS-15 — Daftar jenjang

`GET /api/v1/levels` · Modul `academics` · Akses: Semua pengguna tenant

## MDS-16 — Daftar mapel

`GET /api/v1/subjects` · Modul `academics` · Akses: Semua pengguna tenant

## MDS-17 — Bank bab per mapel-jenjang (untuk evaluasi 45 detik)

`GET /api/v1/topics` · Modul `academics` · Akses: Semua pengguna tenant

## MDS-18 — Daftar paket belajar

`GET /api/v1/packages` · Modul `academics` · Akses: Owner, Admin/Manajer

## MDS-19 — Buat paket belajar & tarif

`POST /api/v1/packages` · Modul `academics` · Akses: Owner, Admin/Manajer

Mode online -> transport 0. Terbitkan package.updated saat diubah.

## MDS-20 — Katalog program untuk Web Company Profile

`GET /public/v1/packages` · Modul `academics` · Akses: Publik

## MDS-21 — Tambah libur lembaga/cabang

`POST /api/v1/holidays` · Modul `academics` · Akses: Owner, Admin/Manajer

## MDS-22 — Unggah XLSX untuk pratinjau

`POST /api/v1/imports` · Modul `imports` · Akses: Owner, Admin/Manajer

Maks. 5.000 baris. Validasi per baris; hasil pratinjau + daftar galat.

## MDS-23 — Konfirmasi impor (berjalan di latar)

`POST /api/v1/imports/:id/confirm` · Modul `imports` · Akses: Owner, Admin/Manajer

Transaksional per batch; baris galat tidak menghentikan baris valid. Sisa kuota hasil impor diteruskan ke Billing (reason migration) via /internal.

## MDS-24 — Tentor yang memenuhi syarat tiket Bursa

`GET /internal/tutors/eligible` · Modul `internal` · Akses: Token layanan

Query: subject_ids, level_id, gender, district. Filter status approved + kompetensi + gender + area layanan.

## MDS-25 — Data tentor ringkas (nama, gender, kontak, status, tier)

`GET /internal/tutors/:id` · Modul `internal` · Akses: Token layanan

## MDS-26 — Detail paket untuk pembuatan kontrak

`GET /internal/packages/:id` · Modul `internal` · Akses: Token layanan

## MDS-27 — Konversi prospek menjadi keluarga + siswa

`POST /internal/families-with-students` · Modul `internal` · Akses: Token layanan

Dipanggil CRM & Contract. Idempoten berdasarkan lead_id (simpan di families.lead_id).

## MDS-28 — Kontak orang tua (nomor WA, nama, opt-in) untuk notifikasi

`GET /internal/families/:id/contacts` · Modul `internal` · Akses: Token layanan

## MDS-29 — Alamat + titik koordinat (titik acuan geofence Home Visit)

`GET /internal/family-addresses/:id` · Modul `internal` · Akses: Token layanan
