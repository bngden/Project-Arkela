# 01 — Database `billing_db`

> Migrasi **sudah tersedia**: `services/billing-service/migrations/001_base.sql` (tabel teknis) dan `002_schema.sql` (tabel domain).
> Jangan membuat ulang tabel. Perubahan skema = berkas migrasi baru `003_<deskripsi>.sql`.

- Ekstensi: tidak ada (dibuat otomatis oleh `infra/postgres/init`).
- Primary key `uuid`. Untuk id yang dibuat di aplikasi gunakan `uuidv7()` dari `@arkela/common`.
- Uang = `bigint` Rupiah tanpa desimal; waktu = `timestamptz` (UTC).
- Kolom bertanda **ref** adalah ID referensi lintas service **tanpa foreign key fisik** (data berada di database lain).
- RLS aktif pada: `billing_contracts`, `document_sequences`, `invoices`, `invoice_items`, `payments`, `payment_transactions`, `receipts`, `quota_ledgers`, `quota_balances`. Akses tabel RLS wajib lewat `db.withTenant(tenantId, fn)`.

## Ringkasan tabel

| Tabel | Fungsi |
|---|---|
| billing_contracts | Read model kontrak (harga, kuota, siswa, kode cabang) dari event. |
| document_sequences | Penomoran INV & KW tanpa celah per cabang per bulan. |
| invoices / invoice_items | Tagihan dan rinciannya; tidak ada hapus fisik. |
| payment_transactions | Transaksi Midtrans per percobaan bayar (order_id unik). |
| payments / receipts | Pembayaran tercatat dan kuitansi. |
| quota_ledgers / quota_balances | Buku besar kuota (sumber kebenaran) + proyeksi saldo yang diperbarui dalam transaksi yang sama. |
| webhook_logs | Payload webhook mentah untuk audit dan pemrosesan ulang. |

## Tabel teknis (001_base.sql)

| Tabel | Dipakai oleh |
|---|---|
| `outbox_events` | `enqueueEvent()` + outbox relay (event keluar) |
| `processed_events` | Konsumen event idempoten |
| `idempotency_keys` | Middleware `idempotent()` (header Idempotency-Key) |


## `billing_contracts`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `contract_id` | `uuid` | PK; read model dari event contract.* |
| `tenant_id` | `uuid` | wajib |
| `branch_id` | `uuid` | wajib |
| `branch_code` | `varchar(10)` | wajib |
| `family_id` | `uuid` | wajib |
| `student_ids` | `uuid[]` | wajib |
| `mode` | `varchar(20)` | wajib |
| `is_trial` | `boolean` | wajib; default false |
| `price_per_session` | `bigint` | wajib |
| `transport_fee` | `bigint` | wajib; default 0 |
| `transport_billing` | `varchar(20)` | wajib |
| `registration_fee` | `bigint` | wajib; default 0 |
| `quota_total` | `smallint` | wajib |
| `status` | `varchar(20)` | wajib |
| `updated_at` | `timestamptz` | wajib; default now() |



## `document_sequences`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `tenant_id` | `uuid` | wajib |
| `kind` | `varchar(5)` | wajib; CHECK kind IN ('INV', 'KW') |
| `branch_code` | `varchar(10)` | wajib |
| `yyyymm` | `char(6)` | wajib |
| `last_number` | `integer` | wajib; default 0 |

**Constraint:** `PRIMARY KEY (tenant_id, kind, branch_code, yyyymm)`



## `invoices`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `branch_id` | `uuid` | wajib |
| `number` | `varchar(40)` | terisi saat issued |
| `family_id` | `uuid` | wajib; ref Master Data |
| `contract_id` | `uuid` | ref CRM & Contract |
| `trigger` | `varchar(20)` | wajib; CHECK trigger IN ('registration', 'quota_critical', 'monthly', 'manual') |
| `status` | `varchar(20)` | wajib; CHECK status IN ('draft', 'issued', 'partially_paid', 'paid', 'overdue', 'void'); default 'draft' |
| `issue_date` | `date` |  |
| `due_date` | `date` |  |
| `subtotal` | `bigint` | wajib; default 0 |
| `discount_total` | `bigint` | wajib; default 0 |
| `total` | `bigint` | wajib; CHECK total >= 0; default 0 |
| `paid_total` | `bigint` | wajib; CHECK paid_total >= 0; default 0 |
| `quota_sessions` | `smallint` | wajib; default 0; kuota yang dikredit saat lunas |
| `pay_token_hash` | `text` | unik |
| `pdf_key` | `text` |  |
| `void_reason` | `text` |  |
| `created_by` | `uuid` |  |
| `created_at` | `timestamptz` | wajib; default now() |
| `updated_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE (tenant_id, number)`



## `invoice_items`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `invoice_id` | `uuid` | FK -> invoices.id; wajib |
| `type` | `varchar(20)` | wajib; CHECK type IN ('package', 'registration', 'transport', 'module', 'penalty', 'discount', 'other') |
| `description` | `varchar(200)` | wajib |
| `quantity` | `integer` | wajib; CHECK quantity > 0; default 1 |
| `unit_price` | `bigint` | wajib |
| `amount` | `bigint` | wajib; negatif untuk diskon |



## `payment_transactions`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `invoice_id` | `uuid` | FK -> invoices.id; wajib |
| `provider` | `varchar(20)` | wajib; default 'midtrans' |
| `order_id` | `varchar(64)` | wajib; unik |
| `gross_amount` | `bigint` | wajib |
| `status` | `varchar(20)` | wajib; CHECK status IN ('pending', 'settlement', 'capture', 'expire', 'cancel', 'deny', 'failure'); default 'pending' |
| `snap_token` | `text` |  |
| `redirect_url` | `text` |  |
| `last_notification` | `jsonb` |  |
| `created_at` | `timestamptz` | wajib; default now() |
| `updated_at` | `timestamptz` | wajib; default now() |



## `payments`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `invoice_id` | `uuid` | FK -> invoices.id; wajib |
| `method` | `varchar(20)` | wajib; CHECK method IN ('manual_transfer', 'midtrans') |
| `amount` | `bigint` | wajib; CHECK amount > 0 |
| `paid_at` | `timestamptz` | wajib |
| `bank_name` | `varchar(60)` |  |
| `proof_key` | `text` |  |
| `payment_transaction_id` | `uuid` | FK -> payment_transactions.id; unik |
| `verified_by` | `uuid` |  |
| `verified_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `receipts`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `payment_id` | `uuid` | FK -> payments.id; wajib; unik |
| `number` | `varchar(40)` | wajib |
| `pdf_key` | `text` |  |
| `issued_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE (tenant_id, number)`



## `quota_ledgers`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `contract_id` | `uuid` | wajib |
| `student_id` | `uuid` | wajib |
| `delta` | `smallint` | wajib; CHECK delta <> 0 |
| `balance_after` | `smallint` | wajib |
| `reason` | `varchar(20)` | wajib; CHECK reason IN ('purchase', 'session', 'cancel_penalty', 'adjustment', 'migration', 'refund', 'dispute_reversal') |
| `ref_type` | `varchar(20)` | wajib; CHECK ref_type IN ('invoice', 'session', 'manual', 'import') |
| `ref_id` | `uuid` | wajib |
| `note` | `text` |  |
| `created_by` | `uuid` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `quota_balances`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `contract_id` | `uuid` | wajib |
| `student_id` | `uuid` | wajib |
| `tenant_id` | `uuid` | wajib |
| `balance` | `smallint` | wajib |
| `updated_at` | `timestamptz` | wajib; default now() |

**Constraint:** `PRIMARY KEY (contract_id, student_id)`



## `webhook_logs`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `provider` | `varchar(20)` | wajib |
| `headers` | `jsonb` | wajib; default '{}' |
| `payload` | `jsonb` | wajib |
| `signature_valid` | `boolean` |  |
| `processed_at` | `timestamptz` |  |
| `error` | `text` |  |
| `received_at` | `timestamptz` | wajib; default now() |

