# 02 — API Notification & Reporting Service

Semua endpoint **sudah didaftarkan** di `services/notification-service/src/modules/*/*.routes.js` dengan middleware akses yang benar
dan merespons `501 NOT_IMPLEMENTED` sampai dikerjakan. Tugasmu mengisi handler-nya, bukan membuat rute baru.

**Konvensi:** JSON `snake_case`; galat `{ "error": { "code", "message", "details", "request_id" } }` (kode di `@arkela/contracts` ERROR_CODES);
paginasi kursor `?cursor=&limit=` (default 20, maks 100); tenant SELALU dari token (`req.tenantId`), tidak pernah dari body.
Endpoint `/internal/*` hanya dapat dipanggil antarlayanan (token layanan) dan tidak diteruskan gateway.

## Ringkasan

| ID | Metode | Path | Akses | Idempotency-Key | Status |
|---|---|---|---|---|---|
| NTF-01 | GET | `/api/v1/notifications` | Semua pengguna login | - | ⬜ Belum |
| NTF-02 | POST | `/api/v1/notifications/:id/read` | Semua pengguna login | - | ⬜ Belum |
| NTF-03 | POST | `/api/v1/broadcasts` | Owner, Admin/Manajer | Ya | ⬜ Belum |
| NTF-04 | GET | `/api/v1/broadcasts/:id/report` | Owner, Admin/Manajer | - | ⬜ Belum |
| NTF-05 | GET | `/api/v1/reports/operational-summary` | Owner, Admin/Manajer (+ izin reports:view untuk Admin) | - | ⬜ Belum |
| NTF-06 | POST | `/api/v1/reports/exports` | Owner, Admin/Manajer (+ izin reports:view untuk Admin) | - | ⬜ Belum |
| NTF-07 | GET | `/api/v1/reports/exports/:id` | Owner, Admin/Manajer | - | ⬜ Belum |
| NTF-08 | POST | `/api/v1/tickets` | Orang Tua, Tentor, Admin/Manajer, Owner | - | ⬜ Belum |
| NTF-09 | GET | `/api/v1/tickets` | Orang Tua, Tentor, Admin/Manajer, Owner | - | ⬜ Belum |
| NTF-10 | POST | `/api/v1/tickets/:id/messages` | Orang Tua, Tentor, Admin/Manajer, Owner | - | ⬜ Belum |
| NTF-11 | PATCH | `/api/v1/tickets/:id` | Owner, Admin/Manajer | - | ⬜ Belum |
| NTF-12 | GET | `/api/v1/webhooks/whatsapp` | Publik | - | ⬜ Belum |
| NTF-13 | POST | `/api/v1/webhooks/whatsapp` | Publik | - | ⬜ Belum |


## NTF-01 — Kotak notifikasi pengguna

`GET /api/v1/notifications` · Modul `notifications` · Akses: Semua pengguna login

## NTF-02 — Tandai dibaca

`POST /api/v1/notifications/:id/read` · Modul `notifications` · Akses: Semua pengguna login

## NTF-03 — Buat & jadwalkan broadcast template

`POST /api/v1/broadcasts` · Modul `broadcasts` · Akses: Owner, Admin/Manajer · Wajib header `Idempotency-Key`

Variabel {nama_ortu}, {nama_anak} diisi otomatis. Laju sesuai batas BSP. Kategori marketing mengurangi kuota WA tenant; kuota habis -> broadcast ditahan.

## NTF-04 — Laporan terkirim/diterima/dibaca/gagal per penerima

`GET /api/v1/broadcasts/:id/report` · Modul `broadcasts` · Akses: Owner, Admin/Manajer

## NTF-05 — Laporan ringkasan operasional per cabang (agregasi)

`GET /api/v1/reports/operational-summary` · Modul `reports` · Akses: Owner, Admin/Manajer (+ izin reports:view untuk Admin)

Fan-out paralel ke tenant /internal/branches, scheduling /internal/stats/sessions, attendance /internal/stats/attendance, billing /internal/stats/revenue & /quota, payroll /internal/stats/payroll (Promise.allSettled). Gabung per branch_id. Sumber gagal -> incomplete_sources.

## NTF-06 — Ekspor laporan XLSX/PDF (latar)

`POST /api/v1/reports/exports` · Modul `reports` · Akses: Owner, Admin/Manajer (+ izin reports:view untuk Admin)

## NTF-07 — Status & signed URL hasil ekspor

`GET /api/v1/reports/exports/:id` · Modul `reports` · Akses: Owner, Admin/Manajer

## NTF-08 — Buat tiket helpdesk

`POST /api/v1/tickets` · Modul `tickets` · Akses: Orang Tua, Tentor, Admin/Manajer, Owner

## NTF-09 — Daftar tiket (pelapor: miliknya)

`GET /api/v1/tickets` · Modul `tickets` · Akses: Orang Tua, Tentor, Admin/Manajer, Owner

## NTF-10 — Balas tiket

`POST /api/v1/tickets/:id/messages` · Modul `tickets` · Akses: Orang Tua, Tentor, Admin/Manajer, Owner

## NTF-11 — Ubah status/penugasan tiket

`PATCH /api/v1/tickets/:id` · Modul `tickets` · Akses: Owner, Admin/Manajer

## NTF-12 — Verifikasi langganan webhook (hub.mode, hub.verify_token, hub.challenge)

`GET /api/v1/webhooks/whatsapp` · Modul `webhooks` · Akses: Publik

## NTF-13 — Status pesan & pesan masuk

`POST /api/v1/webhooks/whatsapp` · Modul `webhooks` · Akses: Publik

Hitung HMAC-SHA256(rawBody, WHATSAPP_APP_SECRET), bandingkan dengan header X-Hub-Signature-256 (setelah 'sha256=') memakai safeEqual. Simpan & proses asinkron; jawab 200 cepat.
