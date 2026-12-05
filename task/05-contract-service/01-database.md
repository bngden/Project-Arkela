# 01 — Database `contract_db`

> Migrasi **sudah tersedia**: `services/contract-service/migrations/001_base.sql` (tabel teknis) dan `002_schema.sql` (tabel domain).
> Jangan membuat ulang tabel. Perubahan skema = berkas migrasi baru `003_<deskripsi>.sql`.

- Ekstensi: tidak ada (dibuat otomatis oleh `infra/postgres/init`).
- Primary key `uuid`. Untuk id yang dibuat di aplikasi gunakan `uuidv7()` dari `@arkela/common`.
- Uang = `bigint` Rupiah tanpa desimal; waktu = `timestamptz` (UTC).
- Kolom bertanda **ref** adalah ID referensi lintas service **tanpa foreign key fisik** (data berada di database lain).
- RLS aktif pada: `leads`, `lead_activities`, `trial_evaluations`, `contracts`, `contract_students`, `contract_subjects`, `contract_status_histories`, `contract_code_sequences`. Akses tabel RLS wajib lewat `db.withTenant(tenantId, fn)`.

## Ringkasan tabel

| Tabel | Fungsi |
|---|---|
| leads / lead_activities | Prospek CRM dan riwayat aktivitasnya. |
| contracts | Kontrak kelas + snapshot harga. CHECK constraint menegakkan aturan mode. |
| contract_students / contract_subjects | Pivot multi-siswa dan multi-mapel. |
| trial_evaluations | Hasil evaluasi trial class. |
| contract_status_histories | Riwayat transisi status (SRS Bab 7.2). |
| contract_code_sequences | Penghitung nomor kontrak per cabang per bulan. |

## Tabel teknis (001_base.sql)

| Tabel | Dipakai oleh |
|---|---|
| `outbox_events` | `enqueueEvent()` + outbox relay (event keluar) |
| `processed_events` | Konsumen event idempoten |
| `idempotency_keys` | Middleware `idempotent()` (header Idempotency-Key) |


## `leads`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `branch_id` | `uuid` | ref Tenant & Subscription |
| `parent_name` | `varchar(120)` | wajib |
| `phone` | `varchar(20)` | wajib |
| `email` | `varchar(160)` |  |
| `student_name` | `varchar(120)` |  |
| `level_text` | `varchar(60)` |  |
| `subjects_text` | `varchar(200)` |  |
| `source` | `varchar(20)` | wajib; CHECK source IN ('website', 'instagram', 'facebook_ads', 'referral', 'walk_in', 'other') |
| `status` | `varchar(20)` | wajib; CHECK status IN ('new', 'contacted', 'trial', 'negotiation', 'converted', 'lost'); default 'new' |
| `lost_reason` | `text` |  |
| `family_id` | `uuid` | ref Master Data (terisi saat converted) |
| `notes` | `text` |  |
| `last_status_changed_at` | `timestamptz` | wajib; default now() |
| `created_at` | `timestamptz` | wajib; default now() |

**Constraint:** `CHECK (status <> 'lost' OR lost_reason IS NOT NULL)`



## `lead_activities`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `lead_id` | `uuid` | FK -> leads.id; wajib |
| `type` | `varchar(20)` | wajib; CHECK type IN ('note', 'call', 'whatsapp', 'status_change', 'trial') |
| `note` | `text` |  |
| `created_by` | `uuid` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `contracts`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `branch_id` | `uuid` | wajib; ref Tenant & Subscription |
| `code` | `varchar(20)` | wajib; {KODE_CABANG}-{YYMM}-{urut 4} |
| `lead_id` | `uuid` | FK -> leads.id |
| `family_id` | `uuid` | wajib; ref Master Data |
| `package_id` | `uuid` | wajib; ref Master Data |
| `tutor_id` | `uuid` | ref Master Data; NULL saat open |
| `is_trial` | `boolean` | wajib; default false |
| `mode` | `varchar(20)` | wajib; CHECK mode IN ('home_visit', 'branch', 'online') |
| `family_address_id` | `uuid` |  |
| `room_id` | `uuid` |  |
| `meeting_url` | `text` |  |
| `session_duration_min` | `smallint` | wajib; CHECK session_duration_min > 0 |
| `price_per_session` | `bigint` | wajib; CHECK price_per_session >= 0; snapshot |
| `tutor_fee_per_session` | `bigint` | wajib; CHECK tutor_fee_per_session >= 0; snapshot |
| `transport_fee` | `bigint` | wajib; CHECK transport_fee >= 0; default 0 |
| `transport_billing` | `varchar(20)` | wajib; CHECK transport_billing IN ('charge_parent', 'pay_tutor', 'both', 'none') |
| `registration_fee` | `bigint` | wajib; default 0 |
| `quota_total` | `smallint` | wajib; CHECK quota_total >= 0 |
| `schedule_type` | `varchar(10)` | wajib; CHECK schedule_type IN ('fixed', 'tentative') |
| `schedule` | `jsonb` | wajib; default '[]'; [{weekday, start_time, end_time}] |
| `schedule_preference` | `text` |  |
| `status` | `varchar(20)` | wajib; CHECK status IN ('draft', 'open', 'tentative', 'active', 'paused', 'completed', 'cancelled'); default 'draft' |
| `start_date` | `date` | wajib |
| `end_date` | `date` |  |
| `custom_price_reason` | `text` |  |
| `cancel_reason` | `text` |  |
| `created_by` | `uuid` |  |
| `created_at` | `timestamptz` | wajib; default now() |
| `updated_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE (tenant_id, code)`; `CHECK (mode <> 'online' OR transport_fee = 0)`; `CHECK (mode <> 'online' OR meeting_url IS NOT NULL)`; `CHECK (mode <> 'branch' OR room_id IS NOT NULL)`; `CHECK (mode <> 'home_visit' OR family_address_id IS NOT NULL)`



## `contract_students`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `contract_id` | `uuid` | FK -> contracts.id; wajib |
| `student_id` | `uuid` | wajib; ref Master Data |
| `tenant_id` | `uuid` | wajib |

**Constraint:** `PRIMARY KEY (contract_id, student_id)`



## `contract_subjects`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `contract_id` | `uuid` | FK -> contracts.id; wajib |
| `subject_id` | `uuid` | wajib; ref Master Data |
| `tenant_id` | `uuid` | wajib |

**Constraint:** `PRIMARY KEY (contract_id, subject_id)`



## `trial_evaluations`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `contract_id` | `uuid` | FK -> contracts.id; wajib; unik |
| `initial_ability` | `smallint` | wajib; CHECK initial_ability BETWEEN 1 AND 5 |
| `main_needs` | `text` |  |
| `recommended_package_id` | `uuid` |  |
| `recommended_frequency` | `smallint` |  |
| `created_by` | `uuid` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `contract_status_histories`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `contract_id` | `uuid` | FK -> contracts.id; wajib |
| `from_status` | `varchar(20)` |  |
| `to_status` | `varchar(20)` | wajib |
| `reason` | `text` |  |
| `changed_by` | `uuid` |  |
| `changed_at` | `timestamptz` | wajib; default now() |



## `contract_code_sequences`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `tenant_id` | `uuid` | wajib |
| `branch_code` | `varchar(10)` | wajib |
| `yymm` | `char(4)` | wajib |
| `last_number` | `integer` | wajib; default 0 |

**Constraint:** `PRIMARY KEY (tenant_id, branch_code, yymm)`

