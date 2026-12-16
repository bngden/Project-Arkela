# 05 — Daftar Tugas CRM & Contract Service

Perbarui kolom **Status** saat mengerjakan: ⬜ Belum → 🟨 Dikerjakan (nama) → ✅ Selesai.
Satu tugas = satu branch `feat/contract-<ID>` dan satu Pull Request (lihat CONTRIBUTING.md).

## Urutan yang disarankan

1. Pahami `01-database.md` dan `04-aturan-bisnis.md`.
2. Kerjakan endpoint inti dan endpoint `/internal/*` lebih dulu (dibutuhkan service lain).
3. Kerjakan handler event (`03-events.md`).
4. Kerjakan job terjadwal dan tugas lainnya.
5. Tulis uji kriteria penerimaan di `PRD.md` bagian 7.

## Tabel tugas

| ID | Tugas | Jenis | Status |
|---|---|---|---|
| CRM-00 | Migrasi 001_base + 002_schema | Database | ✅ Fondasi |
| CRM-01 | POST `/public/v1/leads` — Formulir pendaftaran/booking trial dari situs publik | Endpoint (leads) | ✅ Selesai |
| CRM-02 | GET `/api/v1/leads` — Papan kanban prospek + filter cabang/sumber/status | Endpoint (leads) | ✅ Selesai |
| CRM-03 | POST `/api/v1/leads` — Input prospek manual (Instagram, rujukan, walk-in, dll.) | Endpoint (leads) | ✅ Selesai |
| CRM-04 | PATCH `/api/v1/leads/:id` — Ubah status/catatan prospek | Endpoint (leads) | ✅ Selesai |
| CRM-05 | POST `/api/v1/trials` — Jadwalkan trial class (kontrak is_trial, kuota 1) | Endpoint (leads) | ✅ Selesai |
| CRM-06 | POST `/api/v1/trials/:id/evaluation` — Isi evaluasi trial (FR-ADM-08) | Endpoint (leads) | ✅ Selesai |
| CRM-07 | POST `/api/v1/contracts` — Buat kontrak kelas | Endpoint (contracts) | ✅ Selesai |
| CRM-08 | GET `/api/v1/contracts` — Daftar kontrak + filter status/cabang/tentor | Endpoint (contracts) | ✅ Selesai |
| CRM-09 | GET `/api/v1/contracts/:id` — Detail kontrak | Endpoint (contracts) | ✅ Selesai |
| CRM-10 | PATCH `/api/v1/contracts/:id` — Ubah tentor permanen / harga (wajib alasan) | Endpoint (contracts) | ✅ Selesai |
| CRM-11 | POST `/api/v1/contracts/:id/cancel` — Batalkan kontrak dengan alasan | Endpoint (contracts) | ✅ Selesai |
| CRM-12 | GET `/internal/contracts/:id` — Data kontrak lengkap untuk service lain | Endpoint (internal) | ✅ Selesai |
| CRM-13 | GET `/internal/stats/leads` — Statistik konversi CRM per sumber (laporan) | Endpoint (internal) | ✅ Selesai |
| CRM-14 | Handler `job_order.filled` | Event | ✅ Selesai |
| CRM-15 | Handler `schedule.confirmed` | Event | ✅ Selesai |
| CRM-16 | Handler `invoice.paid` | Event | ✅ Selesai |
| CRM-17 | Handler `quota.exhausted` | Event | ✅ Selesai |
| CRM-18 | Job `lead-follow-up-reminder` (1 jam) | Job | 🟨 Dikerjakan (fondasi dibutuhkan) |
| CRM-19 | Job `complete-idle-contracts` (1 hari) | Job | 🟨 Dikerjakan (fondasi dibutuhkan) |
| CRM-20 | Pembangkit kode kontrak — Fungsi nextContractCode(client, tenantId, branchCode, date) memakai contract_code_sequences dengan SELECT ... FOR UPDATE. | Lainnya | ✅ Selesai |

## Langkah standar per tugas endpoint

1. Buka `src/modules/<modul>/<modul>.routes.js`, cari baris berkomentar ID tugas.
2. Tulis skema zod di `<modul>.schemas.js` → tambahkan `validate({ body/query/params })` sebelum handler.
3. Tulis SQL di `<modul>.repository.js` (fungsi menerima `client`).
4. Tulis logika di `<modul>.service.js` memakai `deps.db.withTenant(req.tenantId, ...)`, `assertTransition()`, `enqueueEvent()`.
5. Tulis handler di `<modul>.controller.js` dengan `asyncHandler()`; ganti `notImplemented('<ID>')` di routes.
6. Tambah uji di `test/`. Jalankan `npm test -w @arkela/contract-service`.
