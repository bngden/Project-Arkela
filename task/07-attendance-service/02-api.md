# 02 — API Attendance & Session Service

Semua endpoint **sudah didaftarkan** di `services/attendance-service/src/modules/*/*.routes.js` dengan middleware akses yang benar
dan merespons `501 NOT_IMPLEMENTED` sampai dikerjakan. Tugasmu mengisi handler-nya, bukan membuat rute baru.

**Konvensi:** JSON `snake_case`; galat `{ "error": { "code", "message", "details", "request_id" } }` (kode di `@arkela/contracts` ERROR_CODES);
paginasi kursor `?cursor=&limit=` (default 20, maks 100); tenant SELALU dari token (`req.tenantId`), tidak pernah dari body.
Endpoint `/internal/*` hanya dapat dipanggil antarlayanan (token layanan) dan tidak diteruskan gateway.

## Ringkasan

| ID | Metode | Path | Akses | Idempotency-Key | Status |
|---|---|---|---|---|---|
| ATT-01 | POST | `/api/v1/sessions/:id/check-in` | Tentor | Ya | ⬜ Belum |
| ATT-02 | POST | `/api/v1/sessions/:id/check-out` | Tentor | Ya | ⬜ Belum |
| ATT-03 | POST | `/api/v1/sessions/:id/report` | Tentor | Ya | ⬜ Belum |
| ATT-04 | PATCH | `/api/v1/sessions/:id/report` | Tentor | - | ⬜ Belum |
| ATT-05 | GET | `/api/v1/attendances/monitor` | Owner, Admin/Manajer | - | ⬜ Belum |
| ATT-06 | GET | `/api/v1/attendances/:sessionId` | Owner, Admin/Manajer | - | ⬜ Belum |
| ATT-07 | POST | `/api/v1/attendances/:sessionId/review` | Owner, Admin/Manajer | - | ⬜ Belum |
| ATT-08 | GET | `/api/v1/attendances/reports` | Owner, Admin/Manajer | - | ⬜ Belum |
| ATT-09 | GET | `/api/v1/families/me/reports` | Orang Tua, Siswa | - | ⬜ Belum |
| ATT-10 | GET | `/internal/stats/attendance` | Token layanan | - | ⬜ Belum |


## ATT-01 — Check-in GPS + swafoto

`POST /api/v1/sessions/:id/check-in` · Modul `check` · Akses: Tentor · Wajib header `Idempotency-Key`

Body: lat, lng, accuracy_m, device_time, selfie (base64/multipart), reason (bila di luar radius), samples[] (3 pengambilan). Tombol aktif mulai 30 menit sebelum mulai. Anomali: OUT_OF_RADIUS, LOW_ACCURACY, MOCK_SUSPECTED, LATE, OFFLINE_SYNC. Mode online tanpa geofence. Terbitkan session.checked_in.

Contoh request:

```json
{ "lat": -7.7956, "lng": 110.3695, "accuracy_m": 18, "device_time": "2026-12-14T09:01:10+07:00", "selfie_base64": "...", "samples": [{ "lat": -7.79561, "lng": 110.36951, "accuracy_m": 25 }] }
```

Contoh respons:

```json
{ "session_id": "...", "status": "ongoing", "distance_m": 42, "anomaly_flags": [] }
```

## ATT-02 — Check-out

`POST /api/v1/sessions/:id/check-out` · Modul `check` · Akses: Tentor · Wajib header `Idempotency-Key`

Minimal 50% durasi atau wajib alasan. Validasi lokasi sama seperti check-in. Terbitkan session.checked_out.

## ATT-03 — Kirim evaluasi 45 detik (pemicu siklus tertutup)

`POST /api/v1/sessions/:id/report` · Modul `check` · Akses: Tentor · Wajib header `Idempotency-Key`

Satu transaksi: session_reports, student_evaluations, session_runs.status=reported, outbox session.reported. Editable 2 jam (laporan WA tidak dikirim ulang).

Contoh request:

```json
{ "subject_id": "...", "topic_id": "...", "material_notes": "Bab 3 pecahan", "photo_keys": [], "students": [{ "student_id": "...", "attendance": "present", "understanding_score": 4, "exercise_score": 85, "note_for_parent": "Sudah paham penjumlahan pecahan." }] }
```

## ATT-04 — Ubah evaluasi (maks. 2 jam setelah kirim)

`PATCH /api/v1/sessions/:id/report` · Modul `check` · Akses: Tentor

## ATT-05 — Monitor presensi hari ini (?date=&branch_id=)

`GET /api/v1/attendances/monitor` · Modul `monitor` · Akses: Owner, Admin/Manajer

## ATT-06 — Detail presensi: titik, jarak, foto (signed URL 15 menit)

`GET /api/v1/attendances/:sessionId` · Modul `monitor` · Akses: Owner, Admin/Manajer

## ATT-07 — Setujui/tolak presensi anomali

`POST /api/v1/attendances/:sessionId/review` · Modul `monitor` · Akses: Owner, Admin/Manajer

Reject -> session_runs disputed + attendance.disputed (Billing kembalikan kuota, Payroll tahan honor). Approve dari disputed -> attendance.resolved.

## ATT-08 — Review jurnal & evaluasi (filter skor < 3)

`GET /api/v1/attendances/reports` · Modul `monitor` · Akses: Owner, Admin/Manajer

## ATT-09 — Riwayat laporan belajar anak (Portal Keluarga)

`GET /api/v1/families/me/reports` · Modul `family` · Akses: Orang Tua, Siswa

## ATT-10 — Statistik presensi per cabang/tentor (laporan)

`GET /internal/stats/attendance` · Modul `internal` · Akses: Token layanan
