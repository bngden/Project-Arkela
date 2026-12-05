# 01 — Database `attendance_db`

> Migrasi **sudah tersedia**: `services/attendance-service/migrations/001_base.sql` (tabel teknis) dan `002_schema.sql` (tabel domain).
> Jangan membuat ulang tabel. Perubahan skema = berkas migrasi baru `003_<deskripsi>.sql`.

- Ekstensi: postgis (dibuat otomatis oleh `infra/postgres/init`).
- Primary key `uuid`. Untuk id yang dibuat di aplikasi gunakan `uuidv7()` dari `@arkela/common`.
- Uang = `bigint` Rupiah tanpa desimal; waktu = `timestamptz` (UTC).
- Kolom bertanda **ref** adalah ID referensi lintas service **tanpa foreign key fisik** (data berada di database lain).
- RLS aktif pada: `session_runs`, `attendances`, `session_reports`, `student_evaluations`, `anomaly_reviews`. Akses tabel RLS wajib lewat `db.withTenant(tenantId, fn)`.

## Ringkasan tabel

| Tabel | Fungsi |
|---|---|
| session_runs | Pelaksanaan sesi (dibuat saat check-in pertama dari data /internal/sessions/:id). Status pelaksanaan, bukan status jadwal. |
| attendances | Rekaman check-in/check-out: koordinat, jarak, akurasi, waktu perangkat & server, swafoto, flag anomali. |
| session_reports | Jurnal kelas per sesi. |
| student_evaluations | Kehadiran & penilaian per siswa (dasar pemotongan kuota). |
| anomaly_reviews | Keputusan Admin/Manajer atas presensi anomali. |

## Tabel teknis (001_base.sql)

| Tabel | Dipakai oleh |
|---|---|
| `outbox_events` | `enqueueEvent()` + outbox relay (event keluar) |
| `processed_events` | Konsumen event idempoten |
| `idempotency_keys` | Middleware `idempotent()` (header Idempotency-Key) |


## `session_runs`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `session_id` | `uuid` | PK; ref Scheduling |
| `tenant_id` | `uuid` | wajib |
| `contract_id` | `uuid` | wajib |
| `branch_id` | `uuid` | wajib |
| `tutor_id` | `uuid` | wajib |
| `mode` | `varchar(20)` | wajib; CHECK mode IN ('home_visit', 'branch', 'online') |
| `starts_at` | `timestamptz` | wajib |
| `ends_at` | `timestamptz` | wajib |
| `is_substitution` | `boolean` | wajib; default false |
| `student_ids` | `uuid[]` | wajib |
| `status` | `varchar(20)` | wajib; CHECK status IN ('ongoing', 'done', 'reported', 'disputed', 'no_show', 'cancelled'); default 'ongoing' |
| `checked_in_at` | `timestamptz` |  |
| `checked_out_at` | `timestamptz` |  |
| `reported_at` | `timestamptz` |  |
| `actual_duration_min` | `smallint` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `attendances`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `session_id` | `uuid` | FK -> session_runs.session_id; wajib |
| `type` | `varchar(10)` | wajib; CHECK type IN ('check_in', 'check_out') |
| `lat` | `double` |  |
| `lng` | `double` |  |
| `location` | `geography(Point, 4326)` |  |
| `accuracy_m` | `numeric(8, 2)` |  |
| `distance_m` | `numeric(10, 2)` |  |
| `device_time` | `timestamptz` |  |
| `server_time` | `timestamptz` | wajib; default now() |
| `selfie_key` | `text` |  |
| `anomaly_flags` | `text[]` | wajib; default '{}' |
| `reason` | `text` |  |
| `device_info` | `jsonb` | wajib; default '{}' |

**Constraint:** `UNIQUE (session_id, type)`



## `session_reports`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `session_id` | `uuid` | PK; FK -> session_runs.session_id |
| `tenant_id` | `uuid` | wajib |
| `subject_id` | `uuid` | ref Master Data |
| `topic_id` | `uuid` | ref Master Data |
| `material_notes` | `text` |  |
| `photo_keys` | `text[]` | wajib; default '{}' |
| `submitted_at` | `timestamptz` | wajib; default now() |
| `editable_until` | `timestamptz` | wajib |
| `updated_at` | `timestamptz` | wajib; default now() |

**Constraint:** `CHECK (cardinality(photo_keys) <= 3)`



## `student_evaluations`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `session_id` | `uuid` | FK -> session_runs.session_id; wajib |
| `student_id` | `uuid` | wajib; ref Master Data |
| `attendance` | `varchar(10)` | wajib; CHECK attendance IN ('present', 'sick', 'permitted', 'absent') |
| `understanding_score` | `smallint` | CHECK understanding_score BETWEEN 1 AND 5 |
| `exercise_score` | `numeric(5, 2)` |  |
| `note_for_parent` | `varchar(300)` |  |

**Constraint:** `UNIQUE (session_id, student_id)`



## `anomaly_reviews`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `session_id` | `uuid` | FK -> session_runs.session_id; wajib |
| `attendance_id` | `uuid` | FK -> attendances.id |
| `decision` | `varchar(10)` | wajib; CHECK decision IN ('approved', 'rejected') |
| `note` | `text` |  |
| `reviewed_by` | `uuid` | wajib |
| `reviewed_at` | `timestamptz` | wajib; default now() |

