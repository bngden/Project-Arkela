# 05 — Daftar Tugas Tenant & Subscription Service

Perbarui kolom **Status** saat mengerjakan: ⬜ Belum → 🟨 Dikerjakan (nama) → ✅ Selesai.
Satu tugas = satu branch `feat/tenant-<ID>` dan satu Pull Request (lihat CONTRIBUTING.md).

## Urutan yang disarankan

1. Pahami `01-database.md` dan `04-aturan-bisnis.md`.
2. Kerjakan endpoint inti dan endpoint `/internal/*` lebih dulu (dibutuhkan service lain).
3. Kerjakan handler event (`03-events.md`).
4. Kerjakan job terjadwal dan tugas lainnya.
5. Tulis uji kriteria penerimaan di `PRD.md` bagian 7.

## Tabel tugas

| ID | Tugas | Jenis | Status |
|---|---|---|---|
| TNT-00 | Migrasi 001_base + 002_schema | Database | ✅ Fondasi |
| TNT-01 | POST `/platform/api/v1/tenants` — Registrasi tenant baru | Endpoint (platform-tenants) | ✅ Selesai (Agis) |
| TNT-02 | GET `/platform/api/v1/tenants` — Daftar tenant + filter status | Endpoint (platform-tenants) | ✅ Selesai (Agis) |
| TNT-03 | PATCH `/platform/api/v1/tenants/:id/status` — Ubah status tenant | Endpoint (platform-tenants) | ✅ Selesai (Agis) |
| TNT-04 | POST `/platform/api/v1/plans` — Buat/ubah paket langganan | Endpoint (platform-tenants) | ✅ Selesai (Agis) |
| TNT-05 | POST `/platform/api/v1/subscription-invoices/:id/mark-paid` — Verifikasi pembayaran langganan | Endpoint (platform-tenants) | ✅ Selesai (Agis) |
| TNT-06 | GET `/api/v1/branches` — Daftar cabang sesuai cakupan | Endpoint (branches) | ✅ Selesai (Agis) |
| TNT-07 | POST `/api/v1/branches` — Tambah cabang | Endpoint (branches) | ✅ Selesai (Agis) |
| TNT-08 | PATCH `/api/v1/branches/:id` — Ubah cabang (alamat, koordinat, jam operasional) | Endpoint (branches) | ✅ Selesai (Agis) |
| TNT-09 | POST `/api/v1/branches/:id/rooms` — Tambah ruangan | Endpoint (branches) | ✅ Selesai (Agis) |
| TNT-10 | GET `/api/v1/settings` — Kebijakan operasional efektif | Endpoint (settings) | ✅ Selesai (Agis) |
| TNT-11 | PUT `/api/v1/settings` — Ubah kebijakan operasional | Endpoint (settings) | ✅ Selesai (Agis) |
| TNT-12 | GET `/api/v1/me/features` — Daftar fitur aktif tenant | Endpoint (settings) | ✅ Selesai (Agis) |
| TNT-13 | GET `/public/v1/site` — Konten Web Company Profile per host | Endpoint (site) | ✅ Selesai (Agis) |
| TNT-14 | PUT `/api/v1/site/settings` — Ubah konten situs | Endpoint (site) | ✅ Selesai (Agis) |
| TNT-15 | Job `retry-owner-account` (5 menit) | Job | ✅ Selesai (Agis) |
| TNT-16 | GET `/internal/tenants/resolve` — Resolusi host/slug -> tenant (dipakai gateway) | Endpoint (internal) | ✅ Fondasi |
| TNT-17 | GET `/internal/branches` — Daftar cabang tenant (laporan, Scheduling) | Endpoint (internal) | ✅ Selesai (Agis) |
| TNT-18 | GET `/internal/branches/:id` — Detail cabang: kode, koordinat, jam operasional | Endpoint (internal) | ✅ Selesai (Agis) |
| TNT-19 | GET `/internal/settings` — Kebijakan operasional efektif untuk service lain | Endpoint (internal) | ✅ Selesai (Agis) |
| TNT-20 | GET `/internal/plan-limits` — Batas paket & pemakaian (dipakai Master Data saat menambah tentor/siswa aktif) | Endpoint (internal) | ✅ Selesai (Agis) |
| TNT-21 | Job `subscription-billing` (1 jam) | Job | ✅ Selesai (Agis) |
| TNT-22 | Seed paket & feature flag default — Sudah ada di migrasi 002 (Starter/Reguler/Bisnis). Konfirmasi nilai final ke tim bisnis. | Lainnya | ⬜ Belum |

## Langkah standar per tugas endpoint

1. Buka `src/modules/<modul>/<modul>.routes.js`, cari baris berkomentar ID tugas.
2. Tulis skema zod di `<modul>.schemas.js` → tambahkan `validate({ body/query/params })` sebelum handler.
3. Tulis SQL di `<modul>.repository.js` (fungsi menerima `client`).
4. Tulis logika di `<modul>.service.js` memakai `deps.db.withTenant(req.tenantId, ...)`, `assertTransition()`, `enqueueEvent()`.
5. Tulis handler di `<modul>.controller.js` dengan `asyncHandler()`; ganti `notImplemented('<ID>')` di routes.
6. Tambah uji di `test/`. Jalankan `npm test -w @arkela/tenant-service`.
