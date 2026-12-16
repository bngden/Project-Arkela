# 05 — Daftar Tugas Attendance & Session Service

Perbarui kolom **Status** saat mengerjakan: ⬜ Belum → 🟨 Dikerjakan (nama) → ✅ Selesai.
Satu tugas = satu branch `feat/attendance-<ID>` dan satu Pull Request (lihat CONTRIBUTING.md).

## Urutan yang disarankan

1. Pahami `01-database.md` dan `04-aturan-bisnis.md`.
2. Kerjakan endpoint inti dan endpoint `/internal/*` lebih dulu (dibutuhkan service lain).
3. Kerjakan handler event (`03-events.md`).
4. Kerjakan job terjadwal dan tugas lainnya.
5. Tulis uji kriteria penerimaan di `PRD.md` bagian 7.

## Tabel tugas

| ID | Tugas | Jenis | Status |
|---|---|---|---|
| ATT-00 | Migrasi 001_base + 002_schema | Database | ✅ Fondasi |
| ATT-01 | POST `/api/v1/sessions/:id/check-in` — Check-in GPS + swafoto | Endpoint (check) | ✅ Selesai |
| ATT-02 | POST `/api/v1/sessions/:id/check-out` — Check-out | Endpoint (check) | ✅ Selesai |
| ATT-03 | POST `/api/v1/sessions/:id/report` — Kirim evaluasi 45 detik (pemicu siklus tertutup) | Endpoint (check) | ✅ Selesai |
| ATT-04 | PATCH `/api/v1/sessions/:id/report` — Ubah evaluasi (maks. 2 jam setelah kirim) | Endpoint (check) | ✅ Selesai |
| ATT-05 | GET `/api/v1/attendances/monitor` — Monitor presensi hari ini (?date=&branch_id=) | Endpoint (monitor) | ✅ Selesai |
| ATT-06 | GET `/api/v1/attendances/:sessionId` — Detail presensi: titik, jarak, foto (signed URL 15 menit) | Endpoint (monitor) | ✅ Selesai |
| ATT-07 | POST `/api/v1/attendances/:sessionId/review` — Setujui/tolak presensi anomali | Endpoint (monitor) | ✅ Selesai |
| ATT-08 | GET `/api/v1/attendances/reports` — Review jurnal & evaluasi (filter skor < 3) | Endpoint (monitor) | ✅ Selesai |
| ATT-09 | GET `/api/v1/families/me/reports` — Riwayat laporan belajar anak (Portal Keluarga) | Endpoint (family) | ✅ Selesai |
| ATT-10 | GET `/internal/stats/attendance` — Statistik presensi per cabang/tentor (laporan) | Endpoint (internal) | ✅ Selesai |
| ATT-11 | Handler `session.rescheduled` | Event | ✅ Selesai |
| ATT-12 | Handler `session.cancelled` | Event | ✅ Selesai |
| ATT-13 | Job `detect-no-show-and-auto-checkout` (10 menit) | Job | 🟨 Dikerjakan — no-show menunggu API daftar sesi Scheduling |
| ATT-14 | Job `pending-evaluation-reminder` (30 menit) | Job | 🟨 Dikerjakan — menunggu event/API Notification |
| ATT-15 | Job `unreviewed-anomaly-alert` (1 jam) | Job | 🟨 Dikerjakan — menunggu event/API Notification |
| ATT-16 | Klien MinIO & signed URL — Modul src/integrations/storage.js (S3 compatible): upload swafoto, buat signed URL 15 menit. Pertimbangkan memindahkan ke @arkela/common bila dipakai service lain (diskusikan dulu). | Lainnya | ✅ Selesai |

## Langkah standar per tugas endpoint

1. Buka `src/modules/<modul>/<modul>.routes.js`, cari baris berkomentar ID tugas.
2. Tulis skema zod di `<modul>.schemas.js` → tambahkan `validate({ body/query/params })` sebelum handler.
3. Tulis SQL di `<modul>.repository.js` (fungsi menerima `client`).
4. Tulis logika di `<modul>.service.js` memakai `deps.db.withTenant(req.tenantId, ...)`, `assertTransition()`, `enqueueEvent()`.
5. Tulis handler di `<modul>.controller.js` dengan `asyncHandler()`; ganti `notImplemented('<ID>')` di routes.
6. Tambah uji di `test/`. Jalankan `npm test -w @arkela/attendance-service`.
