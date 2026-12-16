# 05 — Daftar Tugas Scheduling Service

Perbarui kolom **Status** saat mengerjakan: ⬜ Belum → 🟨 Dikerjakan (nama) → ✅ Selesai.
Satu tugas = satu branch `feat/scheduling-<ID>` dan satu Pull Request (lihat CONTRIBUTING.md).

## Urutan yang disarankan

1. Pahami `01-database.md` dan `04-aturan-bisnis.md`.
2. Kerjakan endpoint inti dan endpoint `/internal/*` lebih dulu (dibutuhkan service lain).
3. Kerjakan handler event (`03-events.md`).
4. Kerjakan job terjadwal dan tugas lainnya.
5. Tulis uji kriteria penerimaan di `PRD.md` bagian 7.

## Tabel tugas

| ID | Tugas | Jenis | Status |
|---|---|---|---|
| SCH-00 | Migrasi 001_base + 002_schema | Database | ✅ Fondasi |
| SCH-01 | POST `/api/v1/contracts/:id/job-order` — Publikasikan kontrak (status open) ke Bursa | Endpoint (job-orders) | ✅ Selesai |
| SCH-02 | GET `/api/v1/job-orders` — Daftar tiket + jumlah pelamar | Endpoint (job-orders) | ✅ Selesai |
| SCH-03 | GET `/api/v1/job-orders/:id/applications` — Pelamar tersaring & terurut (jarak, rating, beban) | Endpoint (job-orders) | ✅ Selesai |
| SCH-04 | GET `/api/v1/job-orders/:id/broadcast-text` — Teks 'Salin Format Siaran WA' (SRS Tabel 5.5) | Endpoint (job-orders) | ✅ Selesai |
| SCH-05 | GET `/api/v1/tutor/job-orders` — Lowongan yang memenuhi syarat untuk tentor login | Endpoint (job-orders) | ✅ Selesai |
| SCH-06 | POST `/api/v1/job-orders/:id/applications` — Tentor melamar | Endpoint (job-orders) | ✅ Selesai |
| SCH-07 | POST `/api/v1/job-orders/:id/applications/:applicationId/withdraw` — Tarik lamaran (selama tiket open) | Endpoint (job-orders) | ✅ Selesai |
| SCH-08 | POST `/api/v1/job-orders/:id/assign` — Tetapkan tentor | Endpoint (job-orders) | ✅ Selesai |
| SCH-09 | GET `/j/:code` — Tautan lamaran dari siaran WhatsApp (magic apply link) | Endpoint (job-orders) | ✅ Selesai |
| SCH-10 | POST `/api/v1/contracts/:id/schedule/confirm` — Kunci jadwal tentatif & bangkitkan sesi | Endpoint (schedules) | ✅ Selesai |
| SCH-11 | GET `/api/v1/sessions` — Kalender/monitor sesi (?date=&from=&to=&branch_id=&tutor_id=&status=) | Endpoint (sessions) | ✅ Selesai |
| SCH-12 | GET `/api/v1/tutor/sessions` — Jadwal tentor (hari ini / rentang) | Endpoint (sessions) | ✅ Selesai |
| SCH-13 | GET `/api/v1/sessions/:id` — Detail sesi (dibatasi kepemilikan) | Endpoint (sessions) | ✅ Selesai |
| SCH-14 | POST `/api/v1/sessions/:id/reschedule` — Pindah jadwal satu sesi | Endpoint (sessions) | ✅ Selesai |
| SCH-15 | POST `/api/v1/sessions/:id/substitute` — Ganti tentor untuk satu sesi (substitusi 1-klik) | Endpoint (sessions) | ✅ Selesai |
| SCH-16 | POST `/api/v1/sessions/:id/cancel` — Batalkan sesi | Endpoint (sessions) | ✅ Selesai |
| SCH-17 | POST `/api/v1/reschedule-requests` — Pengajuan pindah jadwal/izin (FR-TTR-11, FR-ORT-08) | Endpoint (sessions) | ✅ Selesai |
| SCH-18 | POST `/api/v1/reschedule-requests/:id/decide` — Setujui/tolak pengajuan | Endpoint (sessions) | ✅ Selesai |
| SCH-19 | GET `/internal/sessions/:id` — Data sesi untuk presensi (status, tutor, waktu, mode, titik acuan, siswa) | Endpoint (internal) | ✅ Selesai |
| SCH-20 | POST `/internal/conflict-check` — Cek bentrok pola jadwal sebelum kontrak disimpan | Endpoint (internal) | ✅ Selesai |
| SCH-21 | GET `/internal/stats/sessions` — Statistik sesi per cabang & mode (laporan) | Endpoint (internal) | ✅ Selesai |
| SCH-22 | Handler `contract.created` | Event | ✅ Selesai |
| SCH-23 | Handler `contract.updated` | Event | ✅ Selesai |
| SCH-24 | Handler `contract.cancelled` | Event | ✅ Selesai |
| SCH-25 | Handler `tutor.status_changed` | Event | ✅ Selesai |
| SCH-26 | Handler `session.checked_in` | Event | ✅ Selesai |
| SCH-27 | Handler `session.reported` | Event | ✅ Selesai |
| SCH-28 | Handler `session.no_show` | Event | ✅ Selesai |
| SCH-29 | Handler `attendance.disputed` | Event | ✅ Selesai |
| SCH-30 | Handler `attendance.resolved` | Event | ✅ Selesai |
| SCH-31 | Handler `quota.exhausted` | Event | ✅ Selesai |
| SCH-32 | Handler `invoice.paid` | Event | ✅ Selesai |
| SCH-33 | Job `expire-job-orders` (15 menit) | Job | ✅ Selesai |
| SCH-34 | Job `roll-monthly-sessions` (1 hari) | Job | ⚠️ Menunggu endpoint Master Data MDS-26 untuk memverifikasi `billing_scheme` |
| SCH-35 | Mesin pembangkit sesi — Fungsi murni generateSessions(pattern[], startDate, count, timezone, holidays[]) + uji unit (kontrak 2x seminggu kuota 8 -> 8 sesi, melewati libur). | Lainnya | ✅ Selesai |

## Langkah standar per tugas endpoint

1. Buka `src/modules/<modul>/<modul>.routes.js`, cari baris berkomentar ID tugas.
2. Tulis skema zod di `<modul>.schemas.js` → tambahkan `validate({ body/query/params })` sebelum handler.
3. Tulis SQL di `<modul>.repository.js` (fungsi menerima `client`).
4. Tulis logika di `<modul>.service.js` memakai `deps.db.withTenant(req.tenantId, ...)`, `assertTransition()`, `enqueueEvent()`.
5. Tulis handler di `<modul>.controller.js` dengan `asyncHandler()`; ganti `notImplemented('<ID>')` di routes.
6. Tambah uji di `test/`. Jalankan `npm test -w @arkela/scheduling-service`.
