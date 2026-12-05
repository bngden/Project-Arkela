# 02 — API Tenant & Subscription Service

Semua endpoint **sudah didaftarkan** di `services/tenant-service/src/modules/*/*.routes.js` dengan middleware akses yang benar
dan merespons `501 NOT_IMPLEMENTED` sampai dikerjakan. Tugasmu mengisi handler-nya, bukan membuat rute baru.

**Konvensi:** JSON `snake_case`; galat `{ "error": { "code", "message", "details", "request_id" } }` (kode di `@arkela/contracts` ERROR_CODES);
paginasi kursor `?cursor=&limit=` (default 20, maks 100); tenant SELALU dari token (`req.tenantId`), tidak pernah dari body.
Endpoint `/internal/*` hanya dapat dipanggil antarlayanan (token layanan) dan tidak diteruskan gateway.

## Ringkasan

| ID | Metode | Path | Akses | Idempotency-Key | Status |
|---|---|---|---|---|---|
| TNT-01 | POST | `/platform/api/v1/tenants` | Super Admin | Ya | ⬜ Belum |
| TNT-02 | GET | `/platform/api/v1/tenants` | Super Admin | - | ⬜ Belum |
| TNT-03 | PATCH | `/platform/api/v1/tenants/:id/status` | Super Admin | - | ⬜ Belum |
| TNT-04 | POST | `/platform/api/v1/plans` | Super Admin | - | ⬜ Belum |
| TNT-05 | POST | `/platform/api/v1/subscription-invoices/:id/mark-paid` | Super Admin | - | ⬜ Belum |
| TNT-06 | GET | `/api/v1/branches` | Owner, Admin/Manajer | - | ⬜ Belum |
| TNT-07 | POST | `/api/v1/branches` | Owner | - | ⬜ Belum |
| TNT-08 | PATCH | `/api/v1/branches/:id` | Owner | - | ⬜ Belum |
| TNT-09 | POST | `/api/v1/branches/:id/rooms` | Owner, Admin/Manajer (+ izin rooms:manage untuk Admin) | - | ⬜ Belum |
| TNT-10 | GET | `/api/v1/settings` | Owner, Admin/Manajer | - | ⬜ Belum |
| TNT-11 | PUT | `/api/v1/settings` | Owner | - | ⬜ Belum |
| TNT-12 | GET | `/api/v1/me/features` | Semua pengguna tenant | - | ⬜ Belum |
| TNT-13 | GET | `/public/v1/site` | Publik | - | ⬜ Belum |
| TNT-14 | PUT | `/api/v1/site/settings` | Owner | - | ⬜ Belum |
| TNT-16 | GET | `/internal/tenants/resolve` | Token layanan | - | ✅ Fondasi |
| TNT-17 | GET | `/internal/branches` | Token layanan | - | ⬜ Belum |
| TNT-18 | GET | `/internal/branches/:id` | Token layanan | - | ⬜ Belum |
| TNT-19 | GET | `/internal/settings` | Token layanan | - | ⬜ Belum |
| TNT-20 | GET | `/internal/plan-limits` | Token layanan | - | ⬜ Belum |


## TNT-01 — Registrasi tenant baru

`POST /platform/api/v1/tenants` · Modul `platform-tenants` · Akses: Super Admin · Wajib header `Idempotency-Key`

Validasi slug (3-30, huruf kecil/angka/tanda hubung, bukan kata cadangan admin/api/www/app/mail/help/status). Satu transaksi: tenants(trial, trial_ends_at +14 hari), branches 'Cabang Utama', subscriptions, outbox tenant.created. Lalu panggil Identity POST /internal/users untuk Owner; gagal -> owner_pending=true dan job TNT-15 mencoba ulang.

Contoh request:

```json
{ "name": "Bimbel Cerdas", "slug": "cerdas", "owner_name": "Budi", "owner_email": "budi@cerdas.id", "owner_phone": "6281234567890", "city": "Yogyakarta", "timezone": "Asia/Jakarta", "plan_code": "reguler", "start_date": "2026-12-10" }
```

## TNT-02 — Daftar tenant + filter status

`GET /platform/api/v1/tenants` · Modul `platform-tenants` · Akses: Super Admin

## TNT-03 — Ubah status tenant

`PATCH /platform/api/v1/tenants/:id/status` · Modul `platform-tenants` · Akses: Super Admin

Validasi mesin status 'tenant'. Catat tenant_status_histories + platform_audit_logs. Terbitkan tenant.status_changed.

## TNT-04 — Buat/ubah paket langganan

`POST /platform/api/v1/plans` · Modul `platform-tenants` · Akses: Super Admin

Perubahan harga hanya berlaku periode berikutnya (subscriptions menyimpan price_snapshot).

## TNT-05 — Verifikasi pembayaran langganan

`POST /platform/api/v1/subscription-invoices/:id/mark-paid` · Modul `platform-tenants` · Akses: Super Admin

Invoice paid -> perpanjang periode; tenant past_due/suspended -> active.

## TNT-06 — Daftar cabang sesuai cakupan

`GET /api/v1/branches` · Modul `branches` · Akses: Owner, Admin/Manajer

Admin hanya melihat cabang di klaim bids (pakai branchScope(req)).

## TNT-07 — Tambah cabang

`POST /api/v1/branches` · Modul `branches` · Akses: Owner

Cek batas paket (max_branches) -> PLAN_LIMIT_REACHED. Kode cabang unik per tenant (dipakai nomor kontrak & invoice).

## TNT-08 — Ubah cabang (alamat, koordinat, jam operasional)

`PATCH /api/v1/branches/:id` · Modul `branches` · Akses: Owner

Terbitkan branch.updated.

## TNT-09 — Tambah ruangan

`POST /api/v1/branches/:id/rooms` · Modul `branches` · Akses: Owner, Admin/Manajer (+ izin rooms:manage untuk Admin)

## TNT-10 — Kebijakan operasional efektif

`GET /api/v1/settings` · Modul `settings` · Akses: Owner, Admin/Manajer

## TNT-11 — Ubah kebijakan operasional

`PUT /api/v1/settings` · Modul `settings` · Akses: Owner

Validasi rentang nilai sesuai SRS FR-OWN-07 (mis. radius 50-1.000 m). Terbitkan settings.updated.

## TNT-12 — Daftar fitur aktif tenant

`GET /api/v1/me/features` · Modul `settings` · Akses: Semua pengguna tenant

Nilai efektif = override tenant > modul paket > default global (FR-SA-05).

## TNT-13 — Konten Web Company Profile per host

`GET /public/v1/site` · Modul `site` · Akses: Publik

Tenant dari X-Tenant-Id (gateway). Tenant suspended -> kembalikan mode pemeliharaan.

## TNT-14 — Ubah konten situs

`PUT /api/v1/site/settings` · Modul `site` · Akses: Owner

## TNT-16 — Resolusi host/slug -> tenant (dipakai gateway)

`GET /internal/tenants/resolve` · Modul `internal` · Akses: Token layanan

Query ?slug= atau ?host= (domain kustom terverifikasi). Respons { tenant_id, slug, status, timezone }. 404 TENANT_NOT_FOUND bila tidak ada.

## TNT-17 — Daftar cabang tenant (laporan, Scheduling)

`GET /internal/branches` · Modul `internal` · Akses: Token layanan

## TNT-18 — Detail cabang: kode, koordinat, jam operasional

`GET /internal/branches/:id` · Modul `internal` · Akses: Token layanan

## TNT-19 — Kebijakan operasional efektif untuk service lain

`GET /internal/settings` · Modul `internal` · Akses: Token layanan

## TNT-20 — Batas paket & pemakaian (dipakai Master Data saat menambah tentor/siswa aktif)

`GET /internal/plan-limits` · Modul `internal` · Akses: Token layanan
