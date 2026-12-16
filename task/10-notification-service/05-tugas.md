# 05 — Daftar Tugas Notification & Reporting Service

Perbarui kolom **Status** saat mengerjakan: ⬜ Belum → 🟨 Dikerjakan (nama) → ✅ Selesai.
Satu tugas = satu branch `feat/notification-<ID>` dan satu Pull Request (lihat CONTRIBUTING.md).

## Urutan yang disarankan

1. Pahami `01-database.md` dan `04-aturan-bisnis.md`.
2. Kerjakan endpoint inti dan endpoint `/internal/*` lebih dulu (dibutuhkan service lain).
3. Kerjakan handler event (`03-events.md`).
4. Kerjakan job terjadwal dan tugas lainnya.
5. Tulis uji kriteria penerimaan di `PRD.md` bagian 7.

## Tabel tugas

| ID | Tugas | Jenis | Status |
|---|---|---|---|
| NTF-00 | Migrasi 001_base + 002_schema | Database | ✅ Fondasi |
| NTF-01 | GET `/api/v1/notifications` — Kotak notifikasi pengguna | Endpoint (notifications) | 🟨 Dikerjakan (Fadly) |
| NTF-02 | POST `/api/v1/notifications/:id/read` — Tandai dibaca | Endpoint (notifications) | 🟨 Dikerjakan (Fadly) |
| NTF-03 | POST `/api/v1/broadcasts` — Buat & jadwalkan broadcast template | Endpoint (broadcasts) | ✅ Selesai (Fadly) |
| NTF-04 | GET `/api/v1/broadcasts/:id/report` — Laporan terkirim/diterima/dibaca/gagal per penerima | Endpoint (broadcasts) | ✅ Selesai (Fadly) |
| NTF-05 | GET `/api/v1/reports/operational-summary` — Laporan ringkasan operasional per cabang (agregasi) | Endpoint (reports) | 🟨 Dikerjakan (Fadly) |
| NTF-06 | POST `/api/v1/reports/exports` — Ekspor laporan XLSX/PDF (latar) | Endpoint (reports) | ✅ Selesai (Fadly) |
| NTF-07 | GET `/api/v1/reports/exports/:id` — Status & signed URL hasil ekspor | Endpoint (reports) | ✅ Selesai (Fadly) |
| NTF-08 | POST `/api/v1/tickets` — Buat tiket helpdesk | Endpoint (tickets) | ✅ Selesai (Fadly) |
| NTF-09 | GET `/api/v1/tickets` — Daftar tiket (pelapor: miliknya) | Endpoint (tickets) | ✅ Selesai (Fadly) |
| NTF-10 | POST `/api/v1/tickets/:id/messages` — Balas tiket | Endpoint (tickets) | ✅ Selesai (Fadly) |
| NTF-11 | PATCH `/api/v1/tickets/:id` — Ubah status/penugasan tiket | Endpoint (tickets) | ✅ Selesai (Fadly) |
| NTF-12 | GET `/api/v1/webhooks/whatsapp` — Verifikasi langganan webhook (hub.mode, hub.verify_token, hub.challenge) | Endpoint (webhooks) | 🟨 Dikerjakan (Fadly) |
| NTF-13 | POST `/api/v1/webhooks/whatsapp` — Status pesan & pesan masuk | Endpoint (webhooks) | 🟨 Dikerjakan (Fadly) |
| NTF-14 | Handler `auth.otp_requested` | Event | ✅ Selesai (Fadly) |
| NTF-15 | Handler `auth.magic_link_issued` | Event | ✅ Selesai (Fadly) |
| NTF-16 | Handler `tenant.created` | Event | ✅ Selesai (Fadly) |
| NTF-17 | Handler `job_order.opened` | Event | ✅ Selesai (Fadly) |
| NTF-18 | Handler `job_order.filled` | Event | ✅ Selesai (Fadly) |
| NTF-19 | Handler `schedule.confirmed` | Event | ✅ Selesai (Fadly) |
| NTF-20 | Handler `session.rescheduled` | Event | ✅ Selesai (Fadly) |
| NTF-21 | Handler `session.cancelled` | Event | ✅ Selesai (Fadly) |
| NTF-22 | Handler `session.checked_in` | Event | 🟨 Dikerjakan (Fadly) |
| NTF-23 | Handler `session.reported` | Event | 🟨 Dikerjakan (Fadly) |
| NTF-24 | Handler `invoice.issued` | Event | 🟨 Dikerjakan (Fadly) |
| NTF-25 | Handler `invoice.overdue` | Event | 🟨 Dikerjakan (Fadly) |
| NTF-26 | Handler `invoice.paid` | Event | 🟨 Dikerjakan (Fadly) |
| NTF-27 | Handler `quota.critical` | Event | ✅ Selesai (Fadly) |
| NTF-28 | Handler `payroll.approved` | Event | ✅ Selesai (Fadly) |
| NTF-29 | Job `dispatch-outbound-messages` (5 detik) | Job | 🟨 Dikerjakan (Fadly) |
| NTF-30 | Job `daily-reminders` (1 jam) | Job | ✅ Selesai (Fadly) |
| NTF-31 | Job `monthly-owner-report` (1 jam) | Job | ✅ Selesai (Fadly) |
| NTF-32 | Klien WhatsApp BSP — Modul src/integrations/whatsapp.js: sendTemplate(to, templateName, language, components) ke endpoint Cloud API/BSP; verifySignature(rawBody, header) memakai HMAC-SHA256 + safeEqual. Token & app secret dari env. | Lainnya | ✅ Selesai (Fadly) |
| NTF-33 | Seed template N-01..N-16 — Isi message_templates sesuai katalog SRS Tabel 10.2 (nama template Meta menyusul). | Lainnya | ✅ Selesai (Fadly) |

## Langkah standar per tugas endpoint

1. Buka `src/modules/<modul>/<modul>.routes.js`, cari baris berkomentar ID tugas.
2. Tulis skema zod di `<modul>.schemas.js` → tambahkan `validate({ body/query/params })` sebelum handler.
3. Tulis SQL di `<modul>.repository.js` (fungsi menerima `client`).
4. Tulis logika di `<modul>.service.js` memakai `deps.db.withTenant(req.tenantId, ...)`, `assertTransition()`, `enqueueEvent()`.
5. Tulis handler di `<modul>.controller.js` dengan `asyncHandler()`; ganti `notImplemented('<ID>')` di routes.
6. Tambah uji di `test/`. Jalankan `npm test -w @arkela/notification-service`.
