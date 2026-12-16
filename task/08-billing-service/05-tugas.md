# 05 — Daftar Tugas Billing & Payment Service

Perbarui kolom **Status** saat mengerjakan: ⬜ Belum → 🟨 Dikerjakan (nama) → ✅ Selesai.
Satu tugas = satu branch `feat/billing-<ID>` dan satu Pull Request (lihat CONTRIBUTING.md).

## Urutan yang disarankan

1. Pahami `01-database.md` dan `04-aturan-bisnis.md`.
2. Kerjakan endpoint inti dan endpoint `/internal/*` lebih dulu (dibutuhkan service lain).
3. Kerjakan handler event (`03-events.md`).
4. Kerjakan job terjadwal dan tugas lainnya.
5. Tulis uji kriteria penerimaan di `PRD.md` bagian 7.

## Tabel tugas

| ID | Tugas | Jenis | Status |
|---|---|---|---|
| BIL-00 | Migrasi 001_base + 002_schema | Database | ✅ Fondasi |
| BIL-01 | GET `/api/v1/invoices` — Daftar invoice (orang tua: milik keluarganya) | Endpoint (invoices) | 🟨 Dikerjakan (Fadly) |
| BIL-02 | GET `/api/v1/invoices/:id` — Detail invoice + item + pembayaran | Endpoint (invoices) | 🟨 Dikerjakan (Fadly) |
| BIL-03 | POST `/api/v1/invoices` — Buat invoice draf manual | Endpoint (invoices) | 🟨 Dikerjakan (Fadly) |
| BIL-04 | POST `/api/v1/invoices/:id/items` — Tambah item/potongan pada draf | Endpoint (invoices) | 🟨 Dikerjakan (Fadly) |
| BIL-05 | POST `/api/v1/invoices/:id/issue` — Terbitkan invoice (nomor final, PDF, event invoice.issued) | Endpoint (invoices) | 🟨 Dikerjakan (Fadly) |
| BIL-06 | POST `/api/v1/invoices/:id/void` — Void invoice (koreksi = void + terbit ulang) | Endpoint (invoices) | 🟨 Dikerjakan (Fadly) |
| BIL-07 | POST `/api/v1/invoices/:id/payments` — Catat & verifikasi transfer manual | Endpoint (payments) | 🟨 Dikerjakan (Fadly) |
| BIL-08 | POST `/api/v1/invoices/:id/payment-intents` — Buat transaksi Midtrans Snap (Fase 2) | Endpoint (payments) | 🟨 Dikerjakan (Fadly) |
| BIL-09 | GET `/pay/:token` — Halaman/redirect pembayaran dari tautan WhatsApp | Endpoint (payments) | 🟨 Dikerjakan (Fadly) |
| BIL-10 | POST `/api/v1/webhooks/midtrans` — Notifikasi HTTP Midtrans | Endpoint (payments) | 🟨 Dikerjakan (Fadly) |
| BIL-11 | GET `/api/v1/quota` — Saldo & mutasi kuota (?contract_id=&student_id=) | Endpoint (quota) | 🟨 Dikerjakan (Fadly) |
| BIL-12 | POST `/api/v1/quota/adjustments` — Penyesuaian kuota manual (wajib alasan) | Endpoint (quota) | 🟨 Dikerjakan (Fadly) |
| BIL-13 | GET `/internal/stats/revenue` — Pendapatan, piutang, invoice jatuh tempo per cabang | Endpoint (internal) | 🟨 Dikerjakan (Fadly) |
| BIL-14 | GET `/internal/stats/quota` — Siswa dengan kuota kritis per cabang | Endpoint (internal) | 🟨 Dikerjakan (Fadly) |
| BIL-15 | POST `/internal/quota/migrations` — Sisa kuota hasil impor Excel (reason migration) | Endpoint (internal) | 🟨 Dikerjakan (Fadly) |
| BIL-16 | Handler `contract.created` | Event | 🟨 Dikerjakan (Fadly) |
| BIL-17 | Handler `contract.updated` | Event | 🟨 Dikerjakan (Fadly) |
| BIL-18 | Handler `contract.cancelled` | Event | 🟨 Dikerjakan (Fadly) |
| BIL-19 | Handler `session.reported` | Event | 🟨 Dikerjakan (Fadly) |
| BIL-20 | Handler `attendance.disputed` | Event | 🟨 Dikerjakan (Fadly) |
| BIL-21 | Handler `attendance.resolved` | Event | 🟨 Dikerjakan (Fadly) |
| BIL-22 | Job `invoice-reminders-and-overdue` (1 jam) | Job | 🟨 Dikerjakan (Fadly) |
| BIL-23 | Job `monthly-invoices` (1 jam) | Job | ✅ Selesai (Fadly) |
| BIL-24 | Job `midtrans-reconciliation` (1 hari) | Job | 🟨 Dikerjakan (Fadly) |
| BIL-25 | Klien Midtrans — Modul src/integrations/midtrans.js: createSnapTransaction(), verifySignature() memakai sha512 + safeEqual dari @arkela/common, getStatus(order_id). Server key dari env MIDTRANS_SERVER_KEY. | Lainnya | 🟨 Dikerjakan (Fadly) |
| BIL-26 | PDF invoice & kuitansi — Render HTML -> PDF (Gotenberg/Puppeteer), simpan di MinIO, simpan pdf_key. | Lainnya | ✅ Selesai (Fadly) |

## Langkah standar per tugas endpoint

1. Buka `src/modules/<modul>/<modul>.routes.js`, cari baris berkomentar ID tugas.
2. Tulis skema zod di `<modul>.schemas.js` → tambahkan `validate({ body/query/params })` sebelum handler.
3. Tulis SQL di `<modul>.repository.js` (fungsi menerima `client`).
4. Tulis logika di `<modul>.service.js` memakai `deps.db.withTenant(req.tenantId, ...)`, `assertTransition()`, `enqueueEvent()`.
5. Tulis handler di `<modul>.controller.js` dengan `asyncHandler()`; ganti `notImplemented('<ID>')` di routes.
6. Tambah uji di `test/`. Jalankan `npm test -w @arkela/billing-service`.
