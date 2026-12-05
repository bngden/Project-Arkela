# 02 — API Payroll Service

Semua endpoint **sudah didaftarkan** di `services/payroll-service/src/modules/*/*.routes.js` dengan middleware akses yang benar
dan merespons `501 NOT_IMPLEMENTED` sampai dikerjakan. Tugasmu mengisi handler-nya, bukan membuat rute baru.

**Konvensi:** JSON `snake_case`; galat `{ "error": { "code", "message", "details", "request_id" } }` (kode di `@arkela/contracts` ERROR_CODES);
paginasi kursor `?cursor=&limit=` (default 20, maks 100); tenant SELALU dari token (`req.tenantId`), tidak pernah dari body.
Endpoint `/internal/*` hanya dapat dipanggil antarlayanan (token layanan) dan tidak diteruskan gateway.

## Ringkasan

| ID | Metode | Path | Akses | Idempotency-Key | Status |
|---|---|---|---|---|---|
| PAY-01 | GET | `/api/v1/payroll-periods` | Owner, Admin/Manajer (+ izin finance:manage untuk Admin) | - | ⬜ Belum |
| PAY-02 | GET | `/api/v1/payroll-periods/:id` | Owner, Admin/Manajer (+ izin finance:manage untuk Admin) | - | ⬜ Belum |
| PAY-03 | POST | `/api/v1/payroll-periods/:id/close` | Owner, Admin/Manajer (+ izin finance:manage untuk Admin) | - | ⬜ Belum |
| PAY-04 | POST | `/api/v1/payroll-periods/:id/approve` | Owner | Ya | ⬜ Belum |
| PAY-05 | POST | `/api/v1/payroll-periods/:id/mark-transferred` | Owner, Admin/Manajer (+ izin finance:manage untuk Admin) | - | ⬜ Belum |
| PAY-06 | POST | `/api/v1/payrolls/:id/adjustments` | Owner, Admin/Manajer (+ izin finance:manage untuk Admin) | - | ⬜ Belum |
| PAY-07 | GET | `/api/v1/tutor/earnings` | Tentor | - | ⬜ Belum |
| PAY-08 | GET | `/api/v1/tutor/payslips` | Tentor | - | ⬜ Belum |
| PAY-09 | GET | `/api/v1/tutor/payslips/:id` | Tentor | - | ⬜ Belum |
| PAY-10 | GET | `/internal/stats/payroll` | Token layanan | - | ⬜ Belum |


## PAY-01 — Daftar periode & ringkasan

`GET /api/v1/payroll-periods` · Modul `periods` · Akses: Owner, Admin/Manajer (+ izin finance:manage untuk Admin)

## PAY-02 — Draf payroll per tentor

`GET /api/v1/payroll-periods/:id` · Modul `periods` · Akses: Owner, Admin/Manajer (+ izin finance:manage untuk Admin)

## PAY-03 — Tutup buku manual (selain job otomatis)

`POST /api/v1/payroll-periods/:id/close` · Modul `periods` · Akses: Owner, Admin/Manajer (+ izin finance:manage untuk Admin)

## PAY-04 — Setujui payroll & terbitkan slip

`POST /api/v1/payroll-periods/:id/approve` · Modul `periods` · Akses: Owner · Wajib header `Idempotency-Key`

Status approved terkunci; koreksi setelahnya hanya lewat penyesuaian periode berikutnya. Render slip PDF; terbitkan payroll.approved.

## PAY-05 — Tandai sudah ditransfer

`POST /api/v1/payroll-periods/:id/mark-transferred` · Modul `periods` · Akses: Owner, Admin/Manajer (+ izin finance:manage untuk Admin)

## PAY-06 — Tambah bonus/potongan (wajib alasan)

`POST /api/v1/payrolls/:id/adjustments` · Modul `periods` · Akses: Owner, Admin/Manajer (+ izin finance:manage untuk Admin)

## PAY-07 — Estimasi honor berjalan periode ini

`GET /api/v1/tutor/earnings` · Modul `tutor` · Akses: Tentor

## PAY-08 — Daftar slip gaji

`GET /api/v1/tutor/payslips` · Modul `tutor` · Akses: Tentor

## PAY-09 — Unduh slip (signed URL 15 menit)

`GET /api/v1/tutor/payslips/:id` · Modul `tutor` · Akses: Tentor

## PAY-10 — Biaya honor & transport per cabang/periode (laporan)

`GET /internal/stats/payroll` · Modul `internal` · Akses: Token layanan
