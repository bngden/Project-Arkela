# 01 — Database `masterdata_db`

> Migrasi **sudah tersedia**: `services/masterdata-service/migrations/001_base.sql` (tabel teknis) dan `002_schema.sql` (tabel domain).
> Jangan membuat ulang tabel. Perubahan skema = berkas migrasi baru `003_<deskripsi>.sql`.

- Ekstensi: postgis (dibuat otomatis oleh `infra/postgres/init`).
- Primary key `uuid`. Untuk id yang dibuat di aplikasi gunakan `uuidv7()` dari `@arkela/common`.
- Uang = `bigint` Rupiah tanpa desimal; waktu = `timestamptz` (UTC).
- Kolom bertanda **ref** adalah ID referensi lintas service **tanpa foreign key fisik** (data berada di database lain).
- RLS aktif pada: `levels`, `subjects`, `topics`, `tutor_tiers`, `packages`, `package_subjects`, `tutors`, `tutor_documents`, `tutor_competencies`, `tutor_availabilities`, `tutor_unavailable_dates`, `families`, `family_addresses`, `students`, `holidays`, `import_jobs`. Akses tabel RLS wajib lewat `db.withTenant(tenantId, fn)`.

## Ringkasan tabel

| Tabel | Fungsi |
|---|---|
| levels / subjects / topics | Master akademik per tenant; topics = bank bab untuk evaluasi. |
| tutor_tiers | Tingkatan tentor (memengaruhi net fee paket). |
| packages / package_subjects | Paket belajar dan tarif; nilai disalin (snapshot) ke kontrak saat kontrak dibuat. |
| tutors + tutor_documents / competencies / availabilities / unavailable_dates | Profil tentor lengkap. |
| families / family_addresses / students | Data keluarga, alamat bergeokode (titik acuan Home Visit), dan siswa. |
| holidays | Kalender libur. |
| import_jobs | Status impor Excel. |

## Tabel teknis (001_base.sql)

| Tabel | Dipakai oleh |
|---|---|
| `outbox_events` | `enqueueEvent()` + outbox relay (event keluar) |
| `processed_events` | Konsumen event idempoten |
| `idempotency_keys` | Middleware `idempotent()` (header Idempotency-Key) |


## `levels`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `code` | `varchar(20)` | wajib |
| `name` | `varchar(60)` | wajib |
| `sort_order` | `smallint` | wajib; default 0 |

**Constraint:** `UNIQUE (tenant_id, code)`



## `subjects`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `code` | `varchar(20)` | wajib |
| `name` | `varchar(80)` | wajib |

**Constraint:** `UNIQUE (tenant_id, code)`



## `topics`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `subject_id` | `uuid` | FK -> subjects.id; wajib |
| `level_id` | `uuid` | FK -> levels.id; wajib |
| `name` | `varchar(160)` | wajib |
| `sort_order` | `smallint` | wajib; default 0 |



## `tutor_tiers`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `code` | `varchar(20)` | wajib |
| `name` | `varchar(60)` | wajib |

**Constraint:** `UNIQUE (tenant_id, code)`



## `packages`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `code` | `varchar(30)` | wajib |
| `name` | `varchar(120)` | wajib |
| `class_type` | `varchar(20)` | wajib; CHECK class_type IN ('private', 'semi_private', 'group') |
| `max_students` | `smallint` | wajib; CHECK max_students > 0; default 1 |
| `mode` | `varchar(20)` | CHECK mode IN ('home_visit', 'branch', 'online'); NULL = semua mode |
| `billing_scheme` | `varchar(10)` | wajib; CHECK billing_scheme IN ('prepaid', 'monthly'); default 'prepaid' |
| `session_duration_min` | `smallint` | wajib; CHECK session_duration_min > 0 |
| `quota_sessions` | `smallint` | wajib; CHECK quota_sessions >= 0; default 0 |
| `price_per_session` | `bigint` | wajib; CHECK price_per_session >= 0 |
| `tutor_fee_per_session` | `bigint` | wajib; CHECK tutor_fee_per_session >= 0 |
| `transport_fee` | `bigint` | wajib; CHECK transport_fee >= 0; default 0 |
| `transport_billing` | `varchar(20)` | wajib; CHECK transport_billing IN ('charge_parent', 'pay_tutor', 'both', 'none'); default 'none' |
| `registration_fee` | `bigint` | wajib; CHECK registration_fee >= 0; default 0 |
| `is_active` | `boolean` | wajib; default true |
| `is_public` | `boolean` | wajib; default true |
| `created_at` | `timestamptz` | wajib; default now() |
| `updated_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE (tenant_id, code)`



## `package_subjects`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `package_id` | `uuid` | FK -> packages.id; wajib |
| `subject_id` | `uuid` | FK -> subjects.id; wajib |
| `tenant_id` | `uuid` | wajib |

**Constraint:** `PRIMARY KEY (package_id, subject_id)`



## `tutors`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `user_id` | `uuid` | unik; ref Identity & Access |
| `full_name` | `varchar(120)` | wajib |
| `gender` | `varchar(10)` | wajib; CHECK gender IN ('male', 'female') |
| `phone` | `varchar(20)` | wajib |
| `email` | `varchar(160)` |  |
| `tier_id` | `uuid` | FK -> tutor_tiers.id |
| `status` | `varchar(20)` | wajib; CHECK status IN ('pending', 'approved', 'suspended', 'blocked', 'archived'); default 'pending' |
| `domicile_address` | `text` |  |
| `domicile_point` | `geography(Point, 4326)` |  |
| `service_districts` | `text[]` | wajib; default '{}' |
| `bank_name` | `varchar(60)` |  |
| `bank_account_enc` | `text` |  |
| `nik_enc` | `text` |  |
| `rating` | `numeric(2, 1)` |  |
| `compliance_points` | `smallint` | wajib; default 0 |
| `created_at` | `timestamptz` | wajib; default now() |
| `updated_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE (tenant_id, phone)`



## `tutor_documents`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `tutor_id` | `uuid` | FK -> tutors.id; wajib |
| `type` | `varchar(20)` | wajib; CHECK type IN ('ktp', 'cv', 'ijazah', 'other') |
| `object_key` | `text` | wajib |
| `verified_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `tutor_competencies`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `tutor_id` | `uuid` | FK -> tutors.id; wajib |
| `subject_id` | `uuid` | FK -> subjects.id; wajib |
| `level_id` | `uuid` | FK -> levels.id; wajib |
| `tenant_id` | `uuid` | wajib |
| `approved_at` | `timestamptz` |  |

**Constraint:** `PRIMARY KEY (tutor_id, subject_id, level_id)`



## `tutor_availabilities`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `tutor_id` | `uuid` | FK -> tutors.id; wajib |
| `weekday` | `smallint` | wajib; CHECK weekday BETWEEN 0 AND 6 |
| `start_time` | `time` | wajib |
| `end_time` | `time` | wajib |

**Constraint:** `CHECK (end_time > start_time)`



## `tutor_unavailable_dates`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `tutor_id` | `uuid` | FK -> tutors.id; wajib |
| `date` | `date` | wajib |
| `reason` | `text` |  |



## `families`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `name` | `varchar(120)` | wajib |
| `primary_phone` | `varchar(20)` | wajib |
| `email` | `varchar(160)` |  |
| `parent_user_id` | `uuid` | ref Identity & Access |
| `lead_id` | `uuid` | unik; ref CRM & Contract (idempotensi konversi) |
| `lead_source` | `varchar(30)` |  |
| `wa_opt_in` | `boolean` | wajib; default true |
| `consent_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE (tenant_id, primary_phone)`



## `family_addresses`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `family_id` | `uuid` | FK -> families.id; wajib |
| `label` | `varchar(40)` | wajib; default 'Rumah' |
| `address_text` | `text` | wajib |
| `district` | `varchar(80)` |  |
| `city` | `varchar(80)` |  |
| `place_id` | `varchar(255)` |  |
| `location` | `geography(Point, 4326)` |  |
| `is_default` | `boolean` | wajib; default false |



## `students`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `family_id` | `uuid` | FK -> families.id; wajib |
| `full_name` | `varchar(120)` | wajib |
| `gender` | `varchar(10)` | CHECK gender IN ('male', 'female') |
| `birth_date` | `date` |  |
| `school` | `varchar(120)` |  |
| `level_id` | `uuid` | FK -> levels.id |
| `grade` | `varchar(20)` |  |
| `user_id` | `uuid` | ref Identity & Access |
| `pedagogical_profile` | `jsonb` | wajib; default '{}' |
| `medical_notes_enc` | `text` |  |
| `status` | `varchar(20)` | wajib; CHECK status IN ('active', 'inactive', 'alumni'); default 'active' |
| `created_at` | `timestamptz` | wajib; default now() |



## `holidays`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `branch_id` | `uuid` | NULL = seluruh tenant |
| `date` | `date` | wajib |
| `name` | `varchar(120)` | wajib |



## `import_jobs`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `type` | `varchar(20)` | wajib; CHECK type IN ('families', 'students', 'tutors', 'contracts') |
| `object_key` | `text` | wajib |
| `status` | `varchar(20)` | wajib; CHECK status IN ('preview', 'queued', 'running', 'done', 'failed'); default 'preview' |
| `total_rows` | `integer` | wajib; default 0 |
| `success_rows` | `integer` | wajib; default 0 |
| `failed_rows` | `integer` | wajib; default 0 |
| `errors` | `jsonb` | wajib; default '[]' |
| `created_by` | `uuid` |  |
| `created_at` | `timestamptz` | wajib; default now() |
| `finished_at` | `timestamptz` |  |

