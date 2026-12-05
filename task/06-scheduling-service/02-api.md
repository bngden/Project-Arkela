# 02 — API Scheduling Service

Semua endpoint **sudah didaftarkan** di `services/scheduling-service/src/modules/*/*.routes.js` dengan middleware akses yang benar
dan merespons `501 NOT_IMPLEMENTED` sampai dikerjakan. Tugasmu mengisi handler-nya, bukan membuat rute baru.

**Konvensi:** JSON `snake_case`; galat `{ "error": { "code", "message", "details", "request_id" } }` (kode di `@arkela/contracts` ERROR_CODES);
paginasi kursor `?cursor=&limit=` (default 20, maks 100); tenant SELALU dari token (`req.tenantId`), tidak pernah dari body.
Endpoint `/internal/*` hanya dapat dipanggil antarlayanan (token layanan) dan tidak diteruskan gateway.

## Ringkasan

| ID | Metode | Path | Akses | Idempotency-Key | Status |
|---|---|---|---|---|---|
| SCH-01 | POST | `/api/v1/contracts/:id/job-order` | Owner, Admin/Manajer | - | ⬜ Belum |
| SCH-02 | GET | `/api/v1/job-orders` | Owner, Admin/Manajer | - | ⬜ Belum |
| SCH-03 | GET | `/api/v1/job-orders/:id/applications` | Owner, Admin/Manajer | - | ⬜ Belum |
| SCH-04 | GET | `/api/v1/job-orders/:id/broadcast-text` | Owner, Admin/Manajer | - | ⬜ Belum |
| SCH-05 | GET | `/api/v1/tutor/job-orders` | Tentor | - | ⬜ Belum |
| SCH-06 | POST | `/api/v1/job-orders/:id/applications` | Tentor | - | ⬜ Belum |
| SCH-07 | POST | `/api/v1/job-orders/:id/applications/:applicationId/withdraw` | Tentor | - | ⬜ Belum |
| SCH-08 | POST | `/api/v1/job-orders/:id/assign` | Owner, Admin/Manajer | - | ⬜ Belum |
| SCH-09 | GET | `/j/:code` | Publik | - | ⬜ Belum |
| SCH-10 | POST | `/api/v1/contracts/:id/schedule/confirm` | Owner, Admin/Manajer, Tentor | Ya | ⬜ Belum |
| SCH-11 | GET | `/api/v1/sessions` | Owner, Admin/Manajer | - | ⬜ Belum |
| SCH-12 | GET | `/api/v1/tutor/sessions` | Tentor | - | ⬜ Belum |
| SCH-13 | GET | `/api/v1/sessions/:id` | Owner, Admin/Manajer, Tentor, Orang Tua, Siswa | - | ⬜ Belum |
| SCH-14 | POST | `/api/v1/sessions/:id/reschedule` | Owner, Admin/Manajer | Ya | ⬜ Belum |
| SCH-15 | POST | `/api/v1/sessions/:id/substitute` | Owner, Admin/Manajer | - | ⬜ Belum |
| SCH-16 | POST | `/api/v1/sessions/:id/cancel` | Owner, Admin/Manajer | - | ⬜ Belum |
| SCH-17 | POST | `/api/v1/reschedule-requests` | Tentor, Orang Tua | - | ⬜ Belum |
| SCH-18 | POST | `/api/v1/reschedule-requests/:id/decide` | Owner, Admin/Manajer | - | ⬜ Belum |
| SCH-19 | GET | `/internal/sessions/:id` | Token layanan | - | ⬜ Belum |
| SCH-20 | POST | `/internal/conflict-check` | Token layanan | - | ⬜ Belum |
| SCH-21 | GET | `/internal/stats/sessions` | Token layanan | - | ⬜ Belum |


## SCH-01 — Publikasikan kontrak (status open) ke Bursa

`POST /api/v1/contracts/:id/job-order` · Modul `job-orders` · Akses: Owner, Admin/Manajer

Ambil tentor layak dari Master Data. Simpan job_orders (kode {prefiks}-{urut}). Terbitkan job_order.opened berisi eligible_tutor_ids. Tiket hanya memuat kecamatan & jenjang.

## SCH-02 — Daftar tiket + jumlah pelamar

`GET /api/v1/job-orders` · Modul `job-orders` · Akses: Owner, Admin/Manajer

## SCH-03 — Pelamar tersaring & terurut (jarak, rating, beban)

`GET /api/v1/job-orders/:id/applications` · Modul `job-orders` · Akses: Owner, Admin/Manajer

## SCH-04 — Teks 'Salin Format Siaran WA' (SRS Tabel 5.5)

`GET /api/v1/job-orders/:id/broadcast-text` · Modul `job-orders` · Akses: Owner, Admin/Manajer

## SCH-05 — Lowongan yang memenuhi syarat untuk tentor login

`GET /api/v1/tutor/job-orders` · Modul `job-orders` · Akses: Tentor

## SCH-06 — Tentor melamar

`POST /api/v1/job-orders/:id/applications` · Modul `job-orders` · Akses: Tentor

Cek kelayakan ulang; satu lamaran per tentor per tiket (UNIQUE); hanya saat tiket open.

## SCH-07 — Tarik lamaran (selama tiket open)

`POST /api/v1/job-orders/:id/applications/:applicationId/withdraw` · Modul `job-orders` · Akses: Tentor

## SCH-08 — Tetapkan tentor

`POST /api/v1/job-orders/:id/assign` · Modul `job-orders` · Akses: Owner, Admin/Manajer

Cek bentrok tentor terhadap pola jadwal kontrak (bila fixed). Tiket filled, lamaran lain rejected, terbitkan job_order.filled. Tiket harus hilang dari Bursa < 10 detik.

## SCH-09 — Tautan lamaran dari siaran WhatsApp (magic apply link)

`GET /j/:code` · Modul `job-orders` · Akses: Publik

Redirect ke PWA; tampilkan 'Terisi' bila tiket sudah filled.

## SCH-10 — Kunci jadwal tentatif & bangkitkan sesi

`POST /api/v1/contracts/:id/schedule/confirm` · Modul `schedules` · Akses: Owner, Admin/Manajer, Tentor · Wajib header `Idempotency-Key`

Simpan schedule_patterns; bangkitkan sesi; geofence aktif pada jam tersebut. Terbitkan schedule.confirmed + session.generated.

## SCH-11 — Kalender/monitor sesi (?date=&from=&to=&branch_id=&tutor_id=&status=)

`GET /api/v1/sessions` · Modul `sessions` · Akses: Owner, Admin/Manajer

Admin dibatasi cabang di klaim bids.

## SCH-12 — Jadwal tentor (hari ini / rentang)

`GET /api/v1/tutor/sessions` · Modul `sessions` · Akses: Tentor

## SCH-13 — Detail sesi (dibatasi kepemilikan)

`GET /api/v1/sessions/:id` · Modul `sessions` · Akses: Owner, Admin/Manajer, Tentor, Orang Tua, Siswa

## SCH-14 — Pindah jadwal satu sesi

`POST /api/v1/sessions/:id/reschedule` · Modul `sessions` · Akses: Owner, Admin/Manajer · Wajib header `Idempotency-Key`

Satu transaksi: sesi baru (rescheduled_from_id), sesi lama rescheduled, riwayat, outbox session.rescheduled. Bentrok -> SCHEDULE_CONFLICT berisi sesi penyebab.

## SCH-15 — Ganti tentor untuk satu sesi (substitusi 1-klik)

`POST /api/v1/sessions/:id/substitute` · Modul `sessions` · Akses: Owner, Admin/Manajer

is_substitution=true; sesi lain tidak berubah. Honor sesi ini milik tentor pengganti (payload session.reported memakai tutor_id sesi).

## SCH-16 — Batalkan sesi

`POST /api/v1/sessions/:id/cancel` · Modul `sessions` · Akses: Owner, Admin/Manajer

Pembatalan orang tua sebelum batas (default 2 jam) tidak memotong kuota. Terbitkan session.cancelled.

## SCH-17 — Pengajuan pindah jadwal/izin (FR-TTR-11, FR-ORT-08)

`POST /api/v1/reschedule-requests` · Modul `sessions` · Akses: Tentor, Orang Tua

## SCH-18 — Setujui/tolak pengajuan

`POST /api/v1/reschedule-requests/:id/decide` · Modul `sessions` · Akses: Owner, Admin/Manajer

## SCH-19 — Data sesi untuk presensi (status, tutor, waktu, mode, titik acuan, siswa)

`GET /internal/sessions/:id` · Modul `internal` · Akses: Token layanan

## SCH-20 — Cek bentrok pola jadwal sebelum kontrak disimpan

`POST /internal/conflict-check` · Modul `internal` · Akses: Token layanan

Body: { branch_id, room_id, tutor_id, student_ids, schedule[], start_date, sessions_count, duration_min }. Respons { ok, conflicts[] }.

## SCH-21 — Statistik sesi per cabang & mode (laporan)

`GET /internal/stats/sessions` · Modul `internal` · Akses: Token layanan
