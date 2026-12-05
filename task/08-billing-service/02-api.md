# 02 — API Billing & Payment Service

Semua endpoint **sudah didaftarkan** di `services/billing-service/src/modules/*/*.routes.js` dengan middleware akses yang benar
dan merespons `501 NOT_IMPLEMENTED` sampai dikerjakan. Tugasmu mengisi handler-nya, bukan membuat rute baru.

**Konvensi:** JSON `snake_case`; galat `{ "error": { "code", "message", "details", "request_id" } }` (kode di `@arkela/contracts` ERROR_CODES);
paginasi kursor `?cursor=&limit=` (default 20, maks 100); tenant SELALU dari token (`req.tenantId`), tidak pernah dari body.
Endpoint `/internal/*` hanya dapat dipanggil antarlayanan (token layanan) dan tidak diteruskan gateway.

## Ringkasan

| ID | Metode | Path | Akses | Idempotency-Key | Status |
|---|---|---|---|---|---|
| BIL-01 | GET | `/api/v1/invoices` | Owner, Admin/Manajer, Orang Tua | - | ⬜ Belum |
| BIL-02 | GET | `/api/v1/invoices/:id` | Owner, Admin/Manajer, Orang Tua | - | ⬜ Belum |
| BIL-03 | POST | `/api/v1/invoices` | Owner, Admin/Manajer (+ izin finance:manage untuk Admin) | - | ⬜ Belum |
| BIL-04 | POST | `/api/v1/invoices/:id/items` | Owner, Admin/Manajer (+ izin finance:manage untuk Admin) | - | ⬜ Belum |
| BIL-05 | POST | `/api/v1/invoices/:id/issue` | Owner, Admin/Manajer (+ izin finance:manage untuk Admin) | - | ⬜ Belum |
| BIL-06 | POST | `/api/v1/invoices/:id/void` | Owner, Admin/Manajer (+ izin finance:manage untuk Admin) | - | ⬜ Belum |
| BIL-07 | POST | `/api/v1/invoices/:id/payments` | Owner, Admin/Manajer (+ izin finance:manage untuk Admin) | Ya | ⬜ Belum |
| BIL-08 | POST | `/api/v1/invoices/:id/payment-intents` | Orang Tua | Ya | ⬜ Belum |
| BIL-09 | GET | `/pay/:token` | Publik | - | ⬜ Belum |
| BIL-10 | POST | `/api/v1/webhooks/midtrans` | Publik | - | ⬜ Belum |
| BIL-11 | GET | `/api/v1/quota` | Owner, Admin/Manajer, Orang Tua | - | ⬜ Belum |
| BIL-12 | POST | `/api/v1/quota/adjustments` | Owner, Admin/Manajer | Ya | ⬜ Belum |
| BIL-13 | GET | `/internal/stats/revenue` | Token layanan | - | ⬜ Belum |
| BIL-14 | GET | `/internal/stats/quota` | Token layanan | - | ⬜ Belum |
| BIL-15 | POST | `/internal/quota/migrations` | Token layanan | - | ⬜ Belum |


## BIL-01 — Daftar invoice (orang tua: milik keluarganya)

`GET /api/v1/invoices` · Modul `invoices` · Akses: Owner, Admin/Manajer, Orang Tua

Admin perlu izin finance:manage untuk melihat seluruh invoice; orang tua dibatasi family_id miliknya.

## BIL-02 — Detail invoice + item + pembayaran

`GET /api/v1/invoices/:id` · Modul `invoices` · Akses: Owner, Admin/Manajer, Orang Tua

## BIL-03 — Buat invoice draf manual

`POST /api/v1/invoices` · Modul `invoices` · Akses: Owner, Admin/Manajer (+ izin finance:manage untuk Admin)

## BIL-04 — Tambah item/potongan pada draf

`POST /api/v1/invoices/:id/items` · Modul `invoices` · Akses: Owner, Admin/Manajer (+ izin finance:manage untuk Admin)

## BIL-05 — Terbitkan invoice (nomor final, PDF, event invoice.issued)

`POST /api/v1/invoices/:id/issue` · Modul `invoices` · Akses: Owner, Admin/Manajer (+ izin finance:manage untuk Admin)

## BIL-06 — Void invoice (koreksi = void + terbit ulang)

`POST /api/v1/invoices/:id/void` · Modul `invoices` · Akses: Owner, Admin/Manajer (+ izin finance:manage untuk Admin)

Invoice issued tidak dapat diedit. Void tetap tercatat dengan nomor asli dan tidak masuk laporan pendapatan.

## BIL-07 — Catat & verifikasi transfer manual

`POST /api/v1/invoices/:id/payments` · Modul `payments` · Akses: Owner, Admin/Manajer (+ izin finance:manage untuk Admin) · Wajib header `Idempotency-Key`

Cicilan diperbolehkan; kuota bertambah hanya setelah lunas (kecuali kuota proporsional diaktifkan Owner). Lunas -> kuitansi + invoice.paid.

## BIL-08 — Buat transaksi Midtrans Snap (Fase 2)

`POST /api/v1/invoices/:id/payment-intents` · Modul `payments` · Akses: Orang Tua · Wajib header `Idempotency-Key`

order_id = {invoice_id}-{attempt} unik; gross_amount = sisa tagihan. Server key hanya di Billing.

## BIL-09 — Halaman/redirect pembayaran dari tautan WhatsApp

`GET /pay/:token` · Modul `payments` · Akses: Publik

token = pay_token invoice (hash disimpan). Kedaluwarsa saat invoice paid/void.

## BIL-10 — Notifikasi HTTP Midtrans

`POST /api/v1/webhooks/midtrans` · Modul `payments` · Akses: Publik

Simpan payload mentah (webhook_logs). Validasi signature_key = SHA512(order_id + status_code + gross_amount + ServerKey) dengan safeEqual; gagal -> 401 INVALID_SIGNATURE. Idempoten per (order_id, transaction_status). settlement/capture+accept -> lunas; pending dibiarkan; expire/cancel/deny -> percobaan gagal. Selalu jawab 200 setelah tersimpan.

## BIL-11 — Saldo & mutasi kuota (?contract_id=&student_id=)

`GET /api/v1/quota` · Modul `quota` · Akses: Owner, Admin/Manajer, Orang Tua

## BIL-12 — Penyesuaian kuota manual (wajib alasan)

`POST /api/v1/quota/adjustments` · Modul `quota` · Akses: Owner, Admin/Manajer · Wajib header `Idempotency-Key`

## BIL-13 — Pendapatan, piutang, invoice jatuh tempo per cabang

`GET /internal/stats/revenue` · Modul `internal` · Akses: Token layanan

## BIL-14 — Siswa dengan kuota kritis per cabang

`GET /internal/stats/quota` · Modul `internal` · Akses: Token layanan

## BIL-15 — Sisa kuota hasil impor Excel (reason migration)

`POST /internal/quota/migrations` · Modul `internal` · Akses: Token layanan
