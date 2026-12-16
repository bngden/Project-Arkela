# 05 — Daftar Tugas Payroll Service

Perbarui kolom **Status** saat mengerjakan: ⬜ Belum → 🟨 Dikerjakan (nama) → ✅ Selesai.
Satu tugas = satu branch `feat/payroll-<ID>` dan satu Pull Request (lihat CONTRIBUTING.md).

## Urutan yang disarankan

1. Pahami `01-database.md` dan `04-aturan-bisnis.md`.
2. Kerjakan endpoint inti dan endpoint `/internal/*` lebih dulu (dibutuhkan service lain).
3. Kerjakan handler event (`03-events.md`).
4. Kerjakan job terjadwal dan tugas lainnya.
5. Tulis uji kriteria penerimaan di `PRD.md` bagian 7.

## Tabel tugas

| ID | Tugas | Jenis | Status |
|---|---|---|---|
| PAY-00 | Migrasi 001_base + 002_schema | Database | ✅ Fondasi |
| PAY-01 | GET `/api/v1/payroll-periods` — Daftar periode & ringkasan | Endpoint (periods) | 🟨 Dikerjakan (Fadly) |
| PAY-02 | GET `/api/v1/payroll-periods/:id` — Draf payroll per tentor | Endpoint (periods) | 🟨 Dikerjakan (Fadly) |
| PAY-03 | POST `/api/v1/payroll-periods/:id/close` — Tutup buku manual (selain job otomatis) | Endpoint (periods) | 🟨 Dikerjakan (Fadly) |
| PAY-04 | POST `/api/v1/payroll-periods/:id/approve` — Setujui payroll & terbitkan slip | Endpoint (periods) | 🟨 Dikerjakan (Fadly) |
| PAY-05 | POST `/api/v1/payroll-periods/:id/mark-transferred` — Tandai sudah ditransfer | Endpoint (periods) | 🟨 Dikerjakan (Fadly) |
| PAY-06 | POST `/api/v1/payrolls/:id/adjustments` — Tambah bonus/potongan (wajib alasan) | Endpoint (periods) | 🟨 Dikerjakan (Fadly) |
| PAY-07 | GET `/api/v1/tutor/earnings` — Estimasi honor berjalan periode ini | Endpoint (tutor) | 🟨 Dikerjakan (Fadly) |
| PAY-08 | GET `/api/v1/tutor/payslips` — Daftar slip gaji | Endpoint (tutor) | 🟨 Dikerjakan (Fadly) |
| PAY-09 | GET `/api/v1/tutor/payslips/:id` — Unduh slip (signed URL 15 menit) | Endpoint (tutor) | ✅ Selesai (Fadly) |
| PAY-10 | GET `/internal/stats/payroll` — Biaya honor & transport per cabang/periode (laporan) | Endpoint (internal) | 🟨 Dikerjakan (Fadly) |
| PAY-11 | Handler `contract.created` | Event | 🟨 Dikerjakan (Fadly) |
| PAY-12 | Handler `contract.updated` | Event | 🟨 Dikerjakan (Fadly) |
| PAY-13 | Handler `session.reported` | Event | 🟨 Dikerjakan (Fadly) |
| PAY-14 | Handler `attendance.disputed` | Event | 🟨 Dikerjakan (Fadly) |
| PAY-15 | Handler `attendance.resolved` | Event | 🟨 Dikerjakan (Fadly) |
| PAY-16 | Job `close-payroll-period` (1 jam) | Job | 🟨 Dikerjakan (Fadly) |
| PAY-17 | Render slip PDF — Template HTML slip -> PDF, simpan di MinIO tenants/{tenant_id}/payslips/{payroll_id}.pdf. | Lainnya | ✅ Selesai (Fadly) |

## Langkah standar per tugas endpoint

1. Buka `src/modules/<modul>/<modul>.routes.js`, cari baris berkomentar ID tugas.
2. Tulis skema zod di `<modul>.schemas.js` → tambahkan `validate({ body/query/params })` sebelum handler.
3. Tulis SQL di `<modul>.repository.js` (fungsi menerima `client`).
4. Tulis logika di `<modul>.service.js` memakai `deps.db.withTenant(req.tenantId, ...)`, `assertTransition()`, `enqueueEvent()`.
5. Tulis handler di `<modul>.controller.js` dengan `asyncHandler()`; ganti `notImplemented('<ID>')` di routes.
6. Tambah uji di `test/`. Jalankan `npm test -w @arkela/payroll-service`.
