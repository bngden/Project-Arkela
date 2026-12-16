# 05 — Daftar Tugas User & Master Data Service

Perbarui kolom **Status** saat mengerjakan: ⬜ Belum → 🟨 Dikerjakan (nama) → ✅ Selesai.
Satu tugas = satu branch `feat/masterdata-<ID>` dan satu Pull Request (lihat CONTRIBUTING.md).

## Urutan yang disarankan

1. Pahami `01-database.md` dan `04-aturan-bisnis.md`.
2. Kerjakan endpoint inti dan endpoint `/internal/*` lebih dulu (dibutuhkan service lain).
3. Kerjakan handler event (`03-events.md`).
4. Kerjakan job terjadwal dan tugas lainnya.
5. Tulis uji kriteria penerimaan di `PRD.md` bagian 7.

## Tabel tugas

| ID | Tugas | Jenis | Status |
|---|---|---|---|
| MDS-00 | Migrasi 001_base + 002_schema | Database | ✅ Fondasi |
| MDS-01 | GET `/api/v1/tutors` — Daftar & filter tentor (status, mapel, jenjang, kecamatan) | Endpoint (tutors) | ✅ Selesai (Agis) |
| MDS-02 | POST `/api/v1/tutors` — Tambah tentor (status pending) | Endpoint (tutors) | ✅ Selesai (Agis) |
| MDS-03 | GET `/api/v1/tutors/:id` — Detail tentor | Endpoint (tutors) | ✅ Selesai (Agis) |
| MDS-04 | PATCH `/api/v1/tutors/:id` — Ubah profil, tingkatan, area layanan | Endpoint (tutors) | ✅ Selesai (Agis) |
| MDS-05 | PATCH `/api/v1/tutors/:id/status` — Approve/suspend/block/archive | Endpoint (tutors) | ✅ Selesai (Agis) |
| MDS-06 | PUT `/api/v1/tutors/:id/competencies` — Atur kompetensi mapel-jenjang | Endpoint (tutors) | ✅ Selesai (Agis) |
| MDS-07 | GET `/api/v1/tutor/profile` — Profil diri tentor (PWA) | Endpoint (tutors) | ✅ Selesai (Agis) |
| MDS-08 | PUT `/api/v1/tutors/:id/availabilities` — Atur ketersediaan mingguan (FR-TTR-04) | Endpoint (tutors) | ✅ Selesai (Agis) |
| MDS-09 | GET `/api/v1/families` — Daftar keluarga | Endpoint (families) | ✅ Selesai (Agis) |
| MDS-10 | POST `/api/v1/families` — Buat keluarga + alamat | Endpoint (families) | ✅ Selesai (Agis) |
| MDS-11 | GET `/api/v1/families/:id` — Detail keluarga + anak | Endpoint (families) | ✅ Selesai (Agis) |
| MDS-12 | POST `/api/v1/families/:id/addresses` — Tambah alamat keluarga | Endpoint (families) | ✅ Selesai (Agis) |
| MDS-13 | POST `/api/v1/students` — Tambah siswa | Endpoint (families) | ✅ Selesai (Agis) |
| MDS-14 | PATCH `/api/v1/students/:id` — Ubah siswa & profil pedagogis | Endpoint (families) | ✅ Selesai (Agis) |
| MDS-15 | GET `/api/v1/levels` — Daftar jenjang | Endpoint (academics) | ✅ Selesai (Agis) |
| MDS-16 | GET `/api/v1/subjects` — Daftar mapel | Endpoint (academics) | ✅ Selesai (Agis) |
| MDS-17 | GET `/api/v1/topics` — Bank bab per mapel-jenjang (untuk evaluasi 45 detik) | Endpoint (academics) | ✅ Selesai (Agis) |
| MDS-18 | GET `/api/v1/packages` — Daftar paket belajar | Endpoint (academics) | ✅ Selesai (Agis) |
| MDS-19 | POST `/api/v1/packages` — Buat paket belajar & tarif | Endpoint (academics) | ✅ Selesai (Agis) |
| MDS-20 | GET `/public/v1/packages` — Katalog program untuk Web Company Profile | Endpoint (academics) | ✅ Selesai (Agis) |
| MDS-21 | POST `/api/v1/holidays` — Tambah libur lembaga/cabang | Endpoint (academics) | ✅ Selesai (Agis) |
| MDS-22 | POST `/api/v1/imports` — Unggah XLSX untuk pratinjau | Endpoint (imports) | ✅ Selesai (Agis) |
| MDS-23 | POST `/api/v1/imports/:id/confirm` — Konfirmasi impor (berjalan di latar) | Endpoint (imports) | ✅ Selesai (Agis) |
| MDS-24 | GET `/internal/tutors/eligible` — Tentor yang memenuhi syarat tiket Bursa | Endpoint (internal) | ✅ Selesai (Agis) |
| MDS-25 | GET `/internal/tutors/:id` — Data tentor ringkas (nama, gender, kontak, status, tier) | Endpoint (internal) | ✅ Selesai (Agis) |
| MDS-26 | GET `/internal/packages/:id` — Detail paket untuk pembuatan kontrak | Endpoint (internal) | ✅ Selesai (Agis) |
| MDS-27 | POST `/internal/families-with-students` — Konversi prospek menjadi keluarga + siswa | Endpoint (internal) | ✅ Selesai (Agis) |
| MDS-28 | GET `/internal/families/:id/contacts` — Kontak orang tua (nomor WA, nama, opt-in) untuk notifikasi | Endpoint (internal) | ✅ Selesai (Agis) |
| MDS-29 | GET `/internal/family-addresses/:id` — Alamat + titik koordinat (titik acuan geofence Home Visit) | Endpoint (internal) | ✅ Selesai (Agis) |
| MDS-30 | Handler `tenant.created` | Event | ✅ Selesai (Agis) |
| MDS-31 | Klien Google Geocoding — Modul src/integrations/google-maps.js: geocode alamat -> place_id + lat/lng, cache hasil per place_id, fallback pin manual. | Lainnya | ✅ Selesai (Agis) |

## Langkah standar per tugas endpoint

1. Buka `src/modules/<modul>/<modul>.routes.js`, cari baris berkomentar ID tugas.
2. Tulis skema zod di `<modul>.schemas.js` → tambahkan `validate({ body/query/params })` sebelum handler.
3. Tulis SQL di `<modul>.repository.js` (fungsi menerima `client`).
4. Tulis logika di `<modul>.service.js` memakai `deps.db.withTenant(req.tenantId, ...)`, `assertTransition()`, `enqueueEvent()`.
5. Tulis handler di `<modul>.controller.js` dengan `asyncHandler()`; ganti `notImplemented('<ID>')` di routes.
6. Tambah uji di `test/`. Jalankan `npm test -w @arkela/masterdata-service`.
