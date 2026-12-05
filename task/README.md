# Folder `task/` — PRD per service

Setiap folder berisi PRD lengkap satu komponen. Isi folder service selalu sama:

| Berkas | Isi |
|---|---|
| `PRD.md` | Ringkasan, ruang lingkup, dependensi, kriteria penerimaan, Definition of Done |
| `01-database.md` | Tabel, kolom, PK/FK, RLS (migrasi **sudah dibuat** di fondasi) |
| `02-api.md` | Endpoint (publik & internal), hak akses, aturan, contoh request/response |
| `03-events.md` | Event yang diterbitkan & dilanggani + payload |
| `04-aturan-bisnis.md` | Aturan bisnis, mesin status, job terjadwal |
| `05-tugas.md` | Daftar tugas ber-ID + status (diperbarui saat dikerjakan) |
| `CATATAN.md` (opsional) | Usulan perubahan fondasi / pertanyaan untuk tim |

## Ringkasan & pembagian

| Folder | Komponen | Prefiks ID | Jumlah tugas | Sudah di fondasi | Penanggung jawab |
|---|---|---|---|---|---|
| [00-fondasi](00-fondasi/README.md) | Fondasi bersama (packages, infra) | - | - | ✅ | Ketua tim |
| [01-api-gateway](01-api-gateway/PRD.md) | API Gateway (infrastruktur) | `GW` | 6 | 4 | _(isi)_ |
| [02-identity-service](02-identity-service/PRD.md) | Identity & Access Service | `IDN` | 22 | 7 | _(isi)_ |
| [03-tenant-service](03-tenant-service/PRD.md) | Tenant & Subscription Service | `TNT` | 23 | 2 | _(isi)_ |
| [04-masterdata-service](04-masterdata-service/PRD.md) | User & Master Data Service | `MDS` | 32 | 1 | _(isi)_ |
| [05-contract-service](05-contract-service/PRD.md) | CRM & Contract Service | `CRM` | 21 | 1 | _(isi)_ |
| [06-scheduling-service](06-scheduling-service/PRD.md) | Scheduling Service | `SCH` | 36 | 1 | _(isi)_ |
| [07-attendance-service](07-attendance-service/PRD.md) | Attendance & Session Service | `ATT` | 17 | 1 | _(isi)_ |
| [08-billing-service](08-billing-service/PRD.md) | Billing & Payment Service | `BIL` | 27 | 1 | _(isi)_ |
| [09-payroll-service](09-payroll-service/PRD.md) | Payroll Service | `PAY` | 18 | 1 | _(isi)_ |
| [10-notification-service](10-notification-service/PRD.md) | Notification & Reporting Service | `NTF` | 34 | 1 | _(isi)_ |
| [99-integrasi-e2e](99-integrasi-e2e/PRD.md) | Uji ujung-ke-ujung siklus tertutup | `E2E` | 3 | 0 | Semua |

## Urutan pengerjaan (berdasarkan ketergantungan)

```
Tahap 1  Identity (sisa) ─┬─ Tenant & Subscription ── (Gateway sudah jalan)
Tahap 2  User & Master Data ── CRM & Contract ── Scheduling
Tahap 3  Attendance & Session ── Billing & Payment
Tahap 4  Payroll ── Notification & Reporting
Tahap 5  Integrasi Midtrans sandbox + uji e2e (99)
```

Prioritaskan endpoint `/internal/*` karena dipakai service lain:

| Dibutuhkan oleh | Endpoint internal | Pemilik |
|---|---|---|
| Tenant & Subscription | `POST /internal/users` (IDN-15) | Identity |
| CRM & Contract | `GET /internal/packages/:id` (MDS-26), `POST /internal/families-with-students` (MDS-27) | Master Data |
| CRM & Contract | `POST /internal/conflict-check` (SCH-20) | Scheduling |
| Scheduling | `GET /internal/tutors/eligible` (MDS-24), `GET /internal/branches/:id` (TNT-18) | Master Data, Tenant |
| Attendance | `GET /internal/sessions/:id` (SCH-19), `GET /internal/settings` (TNT-19) | Scheduling, Tenant |
| Notification | `GET /internal/families/:id/contacts` (MDS-28), `/internal/stats/*` | Master Data, semua |

## Selama service lain belum siap

- Gunakan data seed (`scripts/seed-data.js`) dan stub respons di uji (mock `deps.internal`).
- Event dapat diuji dengan menerbitkan event contoh dari service penerbit setelah handler-nya selesai,
  atau menulis uji unit handler dengan `client` dari transaksi uji.
