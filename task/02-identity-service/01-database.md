# 01 — Database `identity_db`

> Migrasi **sudah tersedia**: `services/identity-service/migrations/001_base.sql` (tabel teknis) dan `002_schema.sql` (tabel domain).
> Jangan membuat ulang tabel. Perubahan skema = berkas migrasi baru `003_<deskripsi>.sql`.

- Ekstensi: tidak ada (dibuat otomatis oleh `infra/postgres/init`).
- Primary key `uuid`. Untuk id yang dibuat di aplikasi gunakan `uuidv7()` dari `@arkela/common`.
- Uang = `bigint` Rupiah tanpa desimal; waktu = `timestamptz` (UTC).
- Kolom bertanda **ref** adalah ID referensi lintas service **tanpa foreign key fisik** (data berada di database lain).
- RLS aktif pada: tidak ada (filter `tenant_id` WAJIB eksplisit di repository). Akses tabel RLS wajib lewat `db.withTenant(tenantId, fn)`.

## Ringkasan tabel

| Tabel | Fungsi |
|---|---|
| users | Akun login semua peran. tenant_id NULL hanya untuk Super Admin. token_version dinaikkan untuk mencabut token. |
| credentials | Hash kata sandi bcrypt (dipisah dari users agar tidak ikut ter-SELECT). |
| roles / permissions / user_roles / user_permissions | RBAC. Peran bawaan di-seed oleh migrasi. |
| staff_branch_assignments | Cakupan cabang Admin/Manajer; dimasukkan ke klaim bids. |
| otp_codes / magic_link_tokens / refresh_tokens | Disimpan dalam bentuk hash SHA-256, tidak pernah teks asli. |
| login_audits | Jejak login untuk keamanan dan notifikasi perangkat baru. |

## Tabel teknis (001_base.sql)

| Tabel | Dipakai oleh |
|---|---|
| `outbox_events` | `enqueueEvent()` + outbox relay (event keluar) |
| `processed_events` | Konsumen event idempoten |
| `idempotency_keys` | Middleware `idempotent()` (header Idempotency-Key) |


## `users`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | NULL = pengguna platform (Super Admin) |
| `email` | `varchar(160)` |  |
| `phone` | `varchar(20)` |  |
| `full_name` | `varchar(120)` | wajib |
| `status` | `varchar(20)` | wajib; CHECK status IN ('invited', 'active', 'suspended', 'deactivated'); default 'active' |
| `token_version` | `integer` | wajib; default 1 |
| `totp_secret_enc` | `text` |  |
| `failed_login_count` | `smallint` | wajib; default 0 |
| `locked_until` | `timestamptz` |  |
| `last_login_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |
| `updated_at` | `timestamptz` | wajib; default now() |

**Constraint:** `CHECK (email IS NOT NULL OR phone IS NOT NULL)`



## `credentials`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `user_id` | `uuid` | PK; FK -> users.id |
| `password_hash` | `text` | wajib |
| `updated_at` | `timestamptz` | wajib; default now() |



## `roles`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | NULL = peran bawaan sistem |
| `code` | `varchar(40)` | wajib |
| `name` | `varchar(80)` | wajib |
| `is_system` | `boolean` | wajib; default false |

**Constraint:** `UNIQUE NULLS NOT DISTINCT (tenant_id, code)`



## `permissions`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `code` | `varchar(60)` | PK |
| `description` | `text` | wajib |



## `user_roles`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `user_id` | `uuid` | FK -> users.id; wajib |
| `role_id` | `uuid` | FK -> roles.id; wajib |

**Constraint:** `PRIMARY KEY (user_id, role_id)`



## `user_permissions`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `user_id` | `uuid` | FK -> users.id; wajib |
| `permission_code` | `varchar(60)` | FK -> permissions.code; wajib |

**Constraint:** `PRIMARY KEY (user_id, permission_code)`



## `staff_branch_assignments`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `user_id` | `uuid` | FK -> users.id; wajib |
| `tenant_id` | `uuid` | wajib |
| `branch_id` | `uuid` | wajib; ref Tenant & Subscription (tanpa FK fisik) |

**Constraint:** `PRIMARY KEY (user_id, branch_id)`



## `otp_codes`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `phone` | `varchar(20)` | wajib |
| `code_hash` | `text` | wajib |
| `attempts` | `smallint` | wajib; default 0 |
| `expires_at` | `timestamptz` | wajib |
| `consumed_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `magic_link_tokens`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `user_id` | `uuid` | FK -> users.id; wajib |
| `token_hash` | `text` | wajib; unik |
| `expires_at` | `timestamptz` | wajib |
| `consumed_at` | `timestamptz` |  |
| `revoked_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `refresh_tokens`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `user_id` | `uuid` | FK -> users.id; wajib |
| `token_hash` | `text` | wajib; unik |
| `family_id` | `uuid` | wajib |
| `device_label` | `varchar(120)` |  |
| `expires_at` | `timestamptz` | wajib |
| `revoked_at` | `timestamptz` |  |
| `replaced_by` | `uuid` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `login_audits`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `user_id` | `uuid` |  |
| `tenant_id` | `uuid` |  |
| `method` | `varchar(20)` | wajib; CHECK method IN ('password', 'otp', 'magic_link', 'refresh') |
| `success` | `boolean` | wajib |
| `ip` | `inet` |  |
| `user_agent` | `text` |  |
| `created_at` | `timestamptz` | wajib; default now() |

