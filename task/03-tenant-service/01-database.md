# 01 — Database `tenant_db`

> Migrasi **sudah tersedia**: `services/tenant-service/migrations/001_base.sql` (tabel teknis) dan `002_schema.sql` (tabel domain).
> Jangan membuat ulang tabel. Perubahan skema = berkas migrasi baru `003_<deskripsi>.sql`.

- Ekstensi: tidak ada (dibuat otomatis oleh `infra/postgres/init`).
- Primary key `uuid`. Untuk id yang dibuat di aplikasi gunakan `uuidv7()` dari `@arkela/common`.
- Uang = `bigint` Rupiah tanpa desimal; waktu = `timestamptz` (UTC).
- Kolom bertanda **ref** adalah ID referensi lintas service **tanpa foreign key fisik** (data berada di database lain).
- RLS aktif pada: `branches`, `rooms`, `settings`, `site_settings`, `tenant_feature_overrides`. Akses tabel RLS wajib lewat `db.withTenant(tenantId, fn)`.

## Ringkasan tabel

| Tabel | Fungsi |
|---|---|
| plans | Paket langganan dan batas pemakaian. Di-seed sesuai SRS Tabel 4.2. |
| tenants | Lembaga bimbel. Tidak memakai RLS (tabel platform). |
| tenant_status_histories / platform_audit_logs | Jejak perubahan status dan aktivitas Super Admin. |
| subscriptions / subscription_invoices | Langganan tenant ke Arkela (bukan tagihan orang tua). |
| branches / rooms | Cabang + koordinat (titik acuan geofence mode Di Cabang) dan ruangan. RLS aktif. |
| settings | Kebijakan operasional kunci-nilai per tenant atau per cabang. RLS aktif. |
| feature_flags / tenant_feature_overrides | Feature flag global dan override per tenant. |
| site_settings | Konten Web Company Profile. |

## Tabel teknis (001_base.sql)

| Tabel | Dipakai oleh |
|---|---|
| `outbox_events` | `enqueueEvent()` + outbox relay (event keluar) |
| `processed_events` | Konsumen event idempoten |
| `idempotency_keys` | Middleware `idempotent()` (header Idempotency-Key) |


## `plans`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `code` | `varchar(30)` | wajib; unik |
| `name` | `varchar(80)` | wajib |
| `price_monthly` | `bigint` | NULL = ditentukan tim bisnis |
| `price_yearly` | `bigint` |  |
| `max_branches` | `integer` | NULL = tidak terbatas |
| `max_active_tutors` | `integer` |  |
| `max_active_students` | `integer` |  |
| `wa_quota_monthly` | `integer` |  |
| `storage_mb` | `integer` |  |
| `modules` | `text[]` | wajib; default '{}' |
| `is_available` | `boolean` | wajib; default true |
| `created_at` | `timestamptz` | wajib; default now() |



## `tenants`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `name` | `varchar(120)` | wajib |
| `slug` | `varchar(30)` | wajib; unik; CHECK slug ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' |
| `status` | `varchar(20)` | wajib; CHECK status IN ('trial', 'active', 'past_due', 'suspended', 'terminated'); default 'trial' |
| `plan_id` | `uuid` | FK -> plans.id; wajib |
| `city` | `varchar(80)` |  |
| `timezone` | `varchar(32)` | wajib; CHECK timezone IN ('Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'); default 'Asia/Jakarta' |
| `brand_color` | `char(7)` | wajib; default '#1E2A78' |
| `owner_user_id` | `uuid` | ref Identity & Access |
| `owner_email` | `varchar(160)` | wajib |
| `owner_phone` | `varchar(20)` |  |
| `owner_pending` | `boolean` | wajib; default false |
| `trial_ends_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |
| `updated_at` | `timestamptz` | wajib; default now() |



## `tenant_status_histories`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | FK -> tenants.id; wajib |
| `from_status` | `varchar(20)` |  |
| `to_status` | `varchar(20)` | wajib |
| `reason` | `text` |  |
| `changed_by` | `uuid` |  |
| `changed_at` | `timestamptz` | wajib; default now() |



## `tenant_domains`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | FK -> tenants.id; wajib |
| `domain` | `varchar(253)` | wajib; unik |
| `type` | `varchar(10)` | wajib; CHECK type IN ('subdomain', 'custom') |
| `verified_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `subscriptions`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | FK -> tenants.id; wajib |
| `plan_id` | `uuid` | FK -> plans.id; wajib |
| `billing_cycle` | `varchar(10)` | wajib; CHECK billing_cycle IN ('monthly', 'yearly'); default 'monthly' |
| `price_snapshot` | `bigint` |  |
| `current_period_start` | `date` | wajib |
| `current_period_end` | `date` | wajib |
| `status` | `varchar(20)` | wajib; CHECK status IN ('active', 'cancelled'); default 'active' |
| `created_at` | `timestamptz` | wajib; default now() |



## `subscription_invoices`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | FK -> tenants.id; wajib |
| `subscription_id` | `uuid` | FK -> subscriptions.id; wajib |
| `number` | `varchar(30)` | wajib; unik; ARK/INV/{YYYY}/{MM}/{urut 5 digit} |
| `period_start` | `date` | wajib |
| `period_end` | `date` | wajib |
| `amount` | `bigint` | wajib; CHECK amount >= 0 |
| `status` | `varchar(20)` | wajib; CHECK status IN ('draft', 'issued', 'paid', 'overdue', 'void'); default 'issued' |
| `due_date` | `date` | wajib |
| `paid_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `branches`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | FK -> tenants.id; wajib |
| `code` | `varchar(10)` | wajib; dipakai nomor kontrak & invoice, mis. JKS |
| `name` | `varchar(120)` | wajib |
| `address` | `text` |  |
| `latitude` | `double` |  |
| `longitude` | `double` |  |
| `opening_hours` | `jsonb` | wajib; default '{}'; {"1": ["08:00","21:00"], ...} 0=Minggu |
| `is_active` | `boolean` | wajib; default true |
| `created_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE (tenant_id, code)`



## `rooms`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `branch_id` | `uuid` | FK -> branches.id; wajib |
| `name` | `varchar(60)` | wajib |
| `capacity` | `smallint` | wajib; CHECK capacity > 0; default 1 |
| `is_active` | `boolean` | wajib; default true |

**Constraint:** `UNIQUE (branch_id, name)`



## `settings`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | FK -> tenants.id; wajib |
| `branch_id` | `uuid` | FK -> branches.id; NULL = berlaku seluruh tenant |
| `key` | `varchar(60)` | wajib |
| `value` | `jsonb` | wajib |
| `updated_by` | `uuid` |  |
| `updated_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE NULLS NOT DISTINCT (tenant_id, branch_id, key)`



## `feature_flags`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `code` | `varchar(60)` | PK |
| `description` | `text` | wajib |
| `default_enabled` | `boolean` | wajib; default false |



## `tenant_feature_overrides`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `tenant_id` | `uuid` | FK -> tenants.id; wajib |
| `flag_code` | `varchar(60)` | FK -> feature_flags.code; wajib |
| `enabled` | `boolean` | wajib |

**Constraint:** `PRIMARY KEY (tenant_id, flag_code)`



## `site_settings`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `tenant_id` | `uuid` | PK; FK -> tenants.id |
| `tagline` | `varchar(160)` |  |
| `about` | `text` |  |
| `contact_phone` | `varchar(20)` |  |
| `contact_email` | `varchar(160)` |  |
| `hero_image_key` | `text` |  |
| `sections` | `jsonb` | wajib; default '[]' |
| `updated_at` | `timestamptz` | wajib; default now() |



## `platform_audit_logs`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `actor_user_id` | `uuid` |  |
| `action` | `varchar(60)` | wajib |
| `target_type` | `varchar(40)` | wajib |
| `target_id` | `uuid` |  |
| `metadata` | `jsonb` | wajib; default '{}' |
| `created_at` | `timestamptz` | wajib; default now() |

