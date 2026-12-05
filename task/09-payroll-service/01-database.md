# 01 — Database `payroll_db`

> Migrasi **sudah tersedia**: `services/payroll-service/migrations/001_base.sql` (tabel teknis) dan `002_schema.sql` (tabel domain).
> Jangan membuat ulang tabel. Perubahan skema = berkas migrasi baru `003_<deskripsi>.sql`.

- Ekstensi: tidak ada (dibuat otomatis oleh `infra/postgres/init`).
- Primary key `uuid`. Untuk id yang dibuat di aplikasi gunakan `uuidv7()` dari `@arkela/common`.
- Uang = `bigint` Rupiah tanpa desimal; waktu = `timestamptz` (UTC).
- Kolom bertanda **ref** adalah ID referensi lintas service **tanpa foreign key fisik** (data berada di database lain).
- RLS aktif pada: `fee_snapshots`, `payroll_periods`, `payrolls`, `payroll_items`, `payroll_adjustments`. Akses tabel RLS wajib lewat `db.withTenant(tenantId, fn)`.

## Ringkasan tabel

| Tabel | Fungsi |
|---|---|
| fee_snapshots | Salinan net fee & transport kontrak (snapshot, tidak diperbarui diam-diam). |
| payroll_periods / payrolls | Periode tutup buku dan payroll per tentor. |
| payroll_items | Satu baris per sesi reported (UNIQUE session_id) - dasar perhitungan honor. |
| payroll_adjustments | Bonus/potongan dengan alasan wajib. |

## Tabel teknis (001_base.sql)

| Tabel | Dipakai oleh |
|---|---|
| `outbox_events` | `enqueueEvent()` + outbox relay (event keluar) |
| `processed_events` | Konsumen event idempoten |
| `idempotency_keys` | Middleware `idempotent()` (header Idempotency-Key) |


## `fee_snapshots`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `contract_id` | `uuid` | wajib; ref CRM & Contract |
| `tutor_fee_per_session` | `bigint` | wajib; CHECK tutor_fee_per_session >= 0 |
| `transport_fee` | `bigint` | wajib; default 0 |
| `transport_billing` | `varchar(20)` | wajib |
| `mode` | `varchar(20)` | wajib |
| `effective_from` | `timestamptz` | wajib |
| `created_at` | `timestamptz` | wajib; default now() |



## `payroll_periods`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `period_start` | `date` | wajib |
| `period_end` | `date` | wajib |
| `status` | `varchar(20)` | wajib; CHECK status IN ('draft', 'approved', 'transferred'); default 'draft' |
| `closed_at` | `timestamptz` |  |
| `approved_by` | `uuid` |  |
| `approved_at` | `timestamptz` |  |

**Constraint:** `UNIQUE (tenant_id, period_start)`; `CHECK (period_end >= period_start)`



## `payrolls`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `period_id` | `uuid` | FK -> payroll_periods.id; wajib |
| `tutor_id` | `uuid` | wajib; ref Master Data |
| `status` | `varchar(20)` | wajib; CHECK status IN ('draft', 'approved', 'transferred'); default 'draft' |
| `total_sessions` | `integer` | wajib; default 0 |
| `base_amount` | `bigint` | wajib; default 0 |
| `transport_amount` | `bigint` | wajib; default 0 |
| `bonus_amount` | `bigint` | wajib; default 0 |
| `deduction_amount` | `bigint` | wajib; default 0 |
| `total_amount` | `bigint` | wajib; default 0 |
| `slip_pdf_key` | `text` |  |
| `transferred_at` | `timestamptz` |  |

**Constraint:** `UNIQUE (period_id, tutor_id)`



## `payroll_items`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `tutor_id` | `uuid` | wajib |
| `session_id` | `uuid` | wajib; unik; ref Scheduling/Attendance |
| `contract_id` | `uuid` | wajib |
| `branch_id` | `uuid` | wajib |
| `payroll_id` | `uuid` | FK -> payrolls.id |
| `session_starts_at` | `timestamptz` | wajib |
| `duration_min` | `smallint` | wajib |
| `fee_amount` | `bigint` | wajib; CHECK fee_amount >= 0 |
| `transport_amount` | `bigint` | wajib; default 0 |
| `status` | `varchar(20)` | wajib; CHECK status IN ('pending', 'on_hold', 'included'); default 'pending' |
| `created_at` | `timestamptz` | wajib; default now() |



## `payroll_adjustments`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `payroll_id` | `uuid` | FK -> payrolls.id; wajib |
| `type` | `varchar(10)` | wajib; CHECK type IN ('bonus', 'deduction') |
| `amount` | `bigint` | wajib; CHECK amount > 0 |
| `reason` | `text` | wajib |
| `created_by` | `uuid` | wajib |
| `created_at` | `timestamptz` | wajib; default now() |

