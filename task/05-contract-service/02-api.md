# 02 — API CRM & Contract Service

Semua endpoint **sudah didaftarkan** di `services/contract-service/src/modules/*/*.routes.js` dengan middleware akses yang benar
dan merespons `501 NOT_IMPLEMENTED` sampai dikerjakan. Tugasmu mengisi handler-nya, bukan membuat rute baru.

**Konvensi:** JSON `snake_case`; galat `{ "error": { "code", "message", "details", "request_id" } }` (kode di `@arkela/contracts` ERROR_CODES);
paginasi kursor `?cursor=&limit=` (default 20, maks 100); tenant SELALU dari token (`req.tenantId`), tidak pernah dari body.
Endpoint `/internal/*` hanya dapat dipanggil antarlayanan (token layanan) dan tidak diteruskan gateway.

## Ringkasan

| ID | Metode | Path | Akses | Idempotency-Key | Status |
|---|---|---|---|---|---|
| CRM-01 | POST | `/public/v1/leads` | Publik | - | ⬜ Belum |
| CRM-02 | GET | `/api/v1/leads` | Owner, Admin/Manajer | - | ⬜ Belum |
| CRM-03 | POST | `/api/v1/leads` | Owner, Admin/Manajer | - | ⬜ Belum |
| CRM-04 | PATCH | `/api/v1/leads/:id` | Owner, Admin/Manajer | - | ⬜ Belum |
| CRM-05 | POST | `/api/v1/trials` | Owner, Admin/Manajer | - | ⬜ Belum |
| CRM-06 | POST | `/api/v1/trials/:id/evaluation` | Tentor, Admin/Manajer | - | ⬜ Belum |
| CRM-07 | POST | `/api/v1/contracts` | Owner, Admin/Manajer | Ya | ⬜ Belum |
| CRM-08 | GET | `/api/v1/contracts` | Owner, Admin/Manajer | - | ⬜ Belum |
| CRM-09 | GET | `/api/v1/contracts/:id` | Owner, Admin/Manajer, Orang Tua | - | ⬜ Belum |
| CRM-10 | PATCH | `/api/v1/contracts/:id` | Owner, Admin/Manajer | - | ⬜ Belum |
| CRM-11 | POST | `/api/v1/contracts/:id/cancel` | Owner, Admin/Manajer | - | ⬜ Belum |
| CRM-12 | GET | `/internal/contracts/:id` | Token layanan | - | ⬜ Belum |
| CRM-13 | GET | `/internal/stats/leads` | Token layanan | - | ⬜ Belum |


## CRM-01 — Formulir pendaftaran/booking trial dari situs publik

`POST /public/v1/leads` · Modul `leads` · Akses: Publik

Tenant dari X-Tenant-Id (gateway). Wajib captcha + rate limit. Sumber = website.

## CRM-02 — Papan kanban prospek + filter cabang/sumber/status

`GET /api/v1/leads` · Modul `leads` · Akses: Owner, Admin/Manajer

## CRM-03 — Input prospek manual (Instagram, rujukan, walk-in, dll.)

`POST /api/v1/leads` · Modul `leads` · Akses: Owner, Admin/Manajer

## CRM-04 — Ubah status/catatan prospek

`PATCH /api/v1/leads/:id` · Modul `leads` · Akses: Owner, Admin/Manajer

Mesin status 'lead'. converted -> panggil Master Data /internal/families-with-students lalu terbitkan lead.converted dan kembalikan draf kontrak terisi sebagian.

## CRM-05 — Jadwalkan trial class (kontrak is_trial, kuota 1)

`POST /api/v1/trials` · Modul `leads` · Akses: Owner, Admin/Manajer

## CRM-06 — Isi evaluasi trial (FR-ADM-08)

`POST /api/v1/trials/:id/evaluation` · Modul `leads` · Akses: Tentor, Admin/Manajer

## CRM-07 — Buat kontrak kelas

`POST /api/v1/contracts` · Modul `contracts` · Akses: Owner, Admin/Manajer · Wajib header `Idempotency-Key`

Ambil paket dari Master Data (snapshot harga). Cek bentrok ke Scheduling /internal/conflict-check sebelum simpan. Satu transaksi: contracts, contract_students, contract_subjects, riwayat status, outbox contract.created. Status: open (tanpa tentor), tentative (tentor ada, jadwal tentatif), active (tentor + jadwal terkunci).

Contoh request:

```json
{ "branch_id": "...", "family_id": "...", "student_ids": ["..."], "package_id": "...", "subject_ids": ["..."], "mode": "home_visit", "family_address_id": "...", "schedule_type": "fixed", "schedule": [{ "weekday": 1, "start_time": "16:00", "end_time": "17:30" }], "start_date": "2026-12-14", "tutor_id": null, "custom_price_per_session": null, "custom_price_reason": null }
```

Contoh respons:

```json
{ "id": "...", "code": "JKS-2612-0042", "status": "open" }
```

## CRM-08 — Daftar kontrak + filter status/cabang/tentor

`GET /api/v1/contracts` · Modul `contracts` · Akses: Owner, Admin/Manajer

## CRM-09 — Detail kontrak

`GET /api/v1/contracts/:id` · Modul `contracts` · Akses: Owner, Admin/Manajer, Orang Tua

Orang tua hanya kontrak keluarganya (cek family_id milik parent).

## CRM-10 — Ubah tentor permanen / harga (wajib alasan)

`PATCH /api/v1/contracts/:id` · Modul `contracts` · Akses: Owner, Admin/Manajer

Perubahan tentor permanen hanya memengaruhi sesi mendatang (effective_from). Diskon di atas batas butuh persetujuan Owner (Fase 2). Terbitkan contract.updated.

## CRM-11 — Batalkan kontrak dengan alasan

`POST /api/v1/contracts/:id/cancel` · Modul `contracts` · Akses: Owner, Admin/Manajer

Terbitkan contract.cancelled (Scheduling membatalkan sesi mendatang, Billing void invoice draf).

## CRM-12 — Data kontrak lengkap untuk service lain

`GET /internal/contracts/:id` · Modul `internal` · Akses: Token layanan

## CRM-13 — Statistik konversi CRM per sumber (laporan)

`GET /internal/stats/leads` · Modul `internal` · Akses: Token layanan
