# 01 — Database `scheduling_db`

> Migrasi **sudah tersedia**: `services/scheduling-service/migrations/001_base.sql` (tabel teknis) dan `002_schema.sql` (tabel domain).
> Jangan membuat ulang tabel. Perubahan skema = berkas migrasi baru `003_<deskripsi>.sql`.

- Ekstensi: btree_gist, postgis (dibuat otomatis oleh `infra/postgres/init`).
- Primary key `uuid`. Untuk id yang dibuat di aplikasi gunakan `uuidv7()` dari `@arkela/common`.
- Uang = `bigint` Rupiah tanpa desimal; waktu = `timestamptz` (UTC).
- Kolom bertanda **ref** adalah ID referensi lintas service **tanpa foreign key fisik** (data berada di database lain).
- RLS aktif pada: `contract_snapshots`, `schedule_patterns`, `sessions`, `session_students`, `session_status_histories`, `job_orders`, `job_order_sequences`, `job_applications`, `reschedule_requests`. Akses tabel RLS wajib lewat `db.withTenant(tenantId, fn)`.

## Ringkasan tabel

| Tabel | Fungsi |
|---|---|
| contract_snapshots | Read model kontrak dari event; bukan sumber kebenaran kontrak. |
| schedule_patterns | Pola mingguan (hari + jam) per kontrak. |
| sessions | Sesi terjadwal. Dua exclusion constraint mencegah bentrok ruangan dan tentor di tingkat DB. |
| session_students | Peserta sesi (PK gabungan) untuk cek bentrok siswa dan payload event. |
| session_status_histories | Riwayat setiap transisi status sesi. |
| job_orders / job_order_sequences / job_applications | Bursa Order, penomoran tiket, dan lamaran. |
| reschedule_requests | Pengajuan pindah jadwal/izin dari tentor atau orang tua. |

## Tabel teknis (001_base.sql)

| Tabel | Dipakai oleh |
|---|---|
| `outbox_events` | `enqueueEvent()` + outbox relay (event keluar) |
| `processed_events` | Konsumen event idempoten |
| `idempotency_keys` | Middleware `idempotent()` (header Idempotency-Key) |


## `contract_snapshots`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `contract_id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `branch_id` | `uuid` | wajib |
| `family_id` | `uuid` | wajib |
| `tutor_id` | `uuid` |  |
| `mode` | `varchar(20)` | wajib; CHECK mode IN ('home_visit', 'branch', 'online') |
| `room_id` | `uuid` |  |
| `meeting_url` | `text` |  |
| `reference_point` | `geography(Point, 4326)` |  |
| `session_duration_min` | `smallint` | wajib |
| `quota_total` | `smallint` | wajib |
| `student_ids` | `uuid[]` | wajib |
| `status` | `varchar(20)` | wajib |
| `updated_at` | `timestamptz` | wajib; default now() |



## `schedule_patterns`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `contract_id` | `uuid` | wajib; ref CRM & Contract |
| `weekday` | `smallint` | wajib; CHECK weekday BETWEEN 0 AND 6 |
| `start_time` | `time` | wajib |
| `end_time` | `time` | wajib |
| `schedule_type` | `varchar(10)` | wajib; CHECK schedule_type IN ('fixed', 'tentative') |
| `valid_from` | `date` | wajib |
| `status` | `varchar(10)` | wajib; CHECK status IN ('active', 'inactive'); default 'active' |
| `created_at` | `timestamptz` | wajib; default now() |

**Constraint:** `CHECK (end_time > start_time)`



## `sessions`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `branch_id` | `uuid` | wajib; ref Tenant & Subscription |
| `contract_id` | `uuid` | wajib; ref CRM & Contract |
| `schedule_pattern_id` | `uuid` | FK -> schedule_patterns.id |
| `tutor_id` | `uuid` | wajib; ref Master Data (tentor pelaksana) |
| `room_id` | `uuid` | ref Tenant & Subscription |
| `mode` | `varchar(20)` | wajib; CHECK mode IN ('home_visit', 'branch', 'online') |
| `starts_at` | `timestamptz` | wajib |
| `ends_at` | `timestamptz` | wajib |
| `reference_point` | `geography(Point, 4326)` | salinan titik acuan saat sesi dibuat |
| `meeting_url` | `text` |  |
| `status` | `varchar(20)` | wajib; CHECK status IN ('scheduled', 'on_hold', 'ongoing', 'done', 'reported', 'disputed', 'rescheduled', 'cancelled', 'no_show'); default 'scheduled' |
| `is_substitution` | `boolean` | wajib; default false |
| `rescheduled_from_id` | `uuid` | FK -> sessions.id |
| `cancel_reason` | `text` |  |
| `reported_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |
| `updated_at` | `timestamptz` | wajib; default now() |

**Constraint:** `CHECK (ends_at > starts_at)`; `CONSTRAINT sessions_no_room_overlap EXCLUDE USING gist (`; `tenant_id WITH =, room_id WITH =, tstzrange(starts_at, ends_at) WITH &&`; `) WHERE (room_id IS NOT NULL AND status NOT IN ('cancelled', 'rescheduled'))`; `CONSTRAINT sessions_no_tutor_overlap EXCLUDE USING gist (`; `tenant_id WITH =, tutor_id WITH =, tstzrange(starts_at, ends_at) WITH &&`; `) WHERE (status NOT IN ('cancelled', 'rescheduled'))`



## `session_students`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `session_id` | `uuid` | FK -> sessions.id; wajib |
| `student_id` | `uuid` | wajib; ref Master Data |
| `tenant_id` | `uuid` | wajib |

**Constraint:** `PRIMARY KEY (session_id, student_id)`



## `session_status_histories`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `session_id` | `uuid` | FK -> sessions.id; wajib |
| `from_status` | `varchar(20)` |  |
| `to_status` | `varchar(20)` | wajib |
| `reason` | `text` |  |
| `changed_by` | `uuid` |  |
| `changed_at` | `timestamptz` | wajib; default now() |



## `job_order_sequences`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `tenant_id` | `uuid` | PK |
| `last_number` | `integer` | wajib; default 2000 |



## `job_orders`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `contract_id` | `uuid` | wajib; ref CRM & Contract |
| `branch_id` | `uuid` | wajib |
| `code` | `varchar(12)` | wajib; mis. C-2051 |
| `summary` | `text` | wajib |
| `subjects_text` | `varchar(200)` | wajib |
| `level_text` | `varchar(60)` | wajib |
| `mode` | `varchar(20)` | wajib |
| `district` | `varchar(80)` |  |
| `gender_requirement` | `varchar(10)` | wajib; CHECK gender_requirement IN ('any', 'male', 'female'); default 'any' |
| `subject_ids` | `uuid[]` | wajib |
| `level_id` | `uuid` |  |
| `fee_display` | `bigint` | wajib |
| `duration_min` | `smallint` | wajib |
| `schedule_preference` | `text` |  |
| `apply_deadline` | `timestamptz` | wajib |
| `eligible_tutor_ids` | `uuid[]` | wajib; default '{}' |
| `status` | `varchar(20)` | wajib; CHECK status IN ('open', 'filled', 'expired', 'cancelled'); default 'open' |
| `filled_tutor_id` | `uuid` |  |
| `created_by` | `uuid` |  |
| `created_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE (tenant_id, code)`



## `job_applications`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `job_order_id` | `uuid` | FK -> job_orders.id; wajib |
| `tutor_id` | `uuid` | wajib; ref Master Data |
| `note` | `text` |  |
| `proposed_time` | `text` |  |
| `status` | `varchar(20)` | wajib; CHECK status IN ('submitted', 'accepted', 'rejected', 'withdrawn'); default 'submitted' |
| `created_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE (job_order_id, tutor_id)`



## `reschedule_requests`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `session_id` | `uuid` | FK -> sessions.id; wajib |
| `requested_by` | `uuid` | wajib |
| `requester_role` | `varchar(10)` | wajib; CHECK requester_role IN ('tutor', 'parent') |
| `type` | `varchar(20)` | wajib; CHECK type IN ('reschedule', 'leave', 'substitute') |
| `proposed_starts_at` | `timestamptz` |  |
| `reason` | `text` | wajib |
| `status` | `varchar(20)` | wajib; CHECK status IN ('pending', 'approved', 'rejected'); default 'pending' |
| `decided_by` | `uuid` |  |
| `decided_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |

