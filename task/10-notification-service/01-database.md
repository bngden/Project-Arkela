# 01 — Database `notification_db`

> Migrasi **sudah tersedia**: `services/notification-service/migrations/001_base.sql` (tabel teknis) dan `002_schema.sql` (tabel domain).
> Jangan membuat ulang tabel. Perubahan skema = berkas migrasi baru `003_<deskripsi>.sql`.

- Ekstensi: tidak ada (dibuat otomatis oleh `infra/postgres/init`).
- Primary key `uuid`. Untuk id yang dibuat di aplikasi gunakan `uuidv7()` dari `@arkela/common`.
- Uang = `bigint` Rupiah tanpa desimal; waktu = `timestamptz` (UTC).
- Kolom bertanda **ref** adalah ID referensi lintas service **tanpa foreign key fisik** (data berada di database lain).
- RLS aktif pada: `outbound_messages`, `notifications`, `broadcasts`, `broadcast_recipients`, `tickets`, `ticket_messages`, `report_snapshots`, `report_exports`, `contact_optouts`, `wa_usage`. Akses tabel RLS wajib lewat `db.withTenant(tenantId, fn)`.

## Ringkasan tabel

| Tabel | Fungsi |
|---|---|
| message_templates | Template pesan per kode notifikasi & kanal. |
| outbound_messages | Antrean & status pesan keluar; UNIQUE (source_event_id, recipient, kode) menjamin tidak dobel. |
| notifications | Notifikasi in-app per pengguna. |
| broadcasts / broadcast_recipients / contact_optouts / wa_usage | Broadcast, penerima, daftar opt-out, dan pemakaian kuota WA. |
| tickets / ticket_messages | Helpdesk. |
| report_snapshots / report_exports | Hasil agregasi laporan dan ekspor berkas (read model milik layanan ini). |
| webhook_logs | Payload webhook WhatsApp mentah. |

## Tabel teknis (001_base.sql)

| Tabel | Dipakai oleh |
|---|---|
| `outbox_events` | `enqueueEvent()` + outbox relay (event keluar) |
| `processed_events` | Konsumen event idempoten |
| `idempotency_keys` | Middleware `idempotent()` (header Idempotency-Key) |


## `message_templates`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` |  |
| `code` | `varchar(10)` | wajib; N-01 ... N-16, B-xx untuk broadcast |
| `channel` | `varchar(10)` | wajib; CHECK channel IN ('whatsapp', 'email', 'push', 'in_app') |
| `provider_template_name` | `varchar(120)` |  |
| `category` | `varchar(20)` | CHECK category IN ('utility', 'authentication', 'marketing') |
| `language` | `varchar(10)` | wajib; default 'id' |
| `body` | `text` | wajib |
| `is_active` | `boolean` | wajib; default true |

**Constraint:** `UNIQUE NULLS NOT DISTINCT (tenant_id, code, channel)`



## `outbound_messages`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `notification_code` | `varchar(10)` | wajib |
| `channel` | `varchar(10)` | wajib; CHECK channel IN ('whatsapp', 'email', 'push') |
| `recipient` | `varchar(160)` | wajib |
| `recipient_user_id` | `uuid` |  |
| `template_code` | `varchar(10)` |  |
| `variables` | `jsonb` | wajib; default '{}' |
| `priority` | `smallint` | wajib; default 5; 1 = tertinggi (OTP, laporan sesi) |
| `status` | `varchar(20)` | wajib; CHECK status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'held'); default 'queued' |
| `provider_message_id` | `varchar(120)` | unik |
| `attempts` | `smallint` | wajib; default 0 |
| `next_attempt_at` | `timestamptz` | wajib; default now() |
| `last_error` | `text` |  |
| `source_event_id` | `uuid` |  |
| `broadcast_id` | `uuid` |  |
| `created_at` | `timestamptz` | wajib; default now() |
| `updated_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE NULLS NOT DISTINCT (source_event_id, recipient, notification_code)`



## `notifications`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `user_id` | `uuid` | wajib |
| `code` | `varchar(10)` |  |
| `title` | `varchar(160)` | wajib |
| `body` | `text` | wajib |
| `link` | `text` |  |
| `read_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |



## `broadcasts`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `template_code` | `varchar(10)` | wajib |
| `category` | `varchar(20)` | wajib |
| `segment` | `jsonb` | wajib; filter target |
| `scheduled_at` | `timestamptz` |  |
| `status` | `varchar(20)` | wajib; CHECK status IN ('draft', 'scheduled', 'sending', 'done', 'held', 'cancelled'); default 'draft' |
| `created_by` | `uuid` | wajib |
| `created_at` | `timestamptz` | wajib; default now() |



## `broadcast_recipients`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `broadcast_id` | `uuid` | FK -> broadcasts.id; wajib |
| `recipient` | `varchar(160)` | wajib |
| `tenant_id` | `uuid` | wajib |
| `message_id` | `uuid` | FK -> outbound_messages.id |

**Constraint:** `PRIMARY KEY (broadcast_id, recipient)`



## `contact_optouts`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `tenant_id` | `uuid` | wajib |
| `phone` | `varchar(20)` | wajib |
| `created_at` | `timestamptz` | wajib; default now() |

**Constraint:** `PRIMARY KEY (tenant_id, phone)`



## `wa_usage`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `tenant_id` | `uuid` | wajib |
| `yyyymm` | `char(6)` | wajib |
| `category` | `varchar(20)` | wajib |
| `count` | `integer` | wajib; default 0 |

**Constraint:** `PRIMARY KEY (tenant_id, yyyymm, category)`



## `tickets`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `reporter_user_id` | `uuid` | wajib |
| `reporter_role` | `varchar(10)` | wajib |
| `category` | `varchar(20)` | wajib; CHECK category IN ('schedule', 'tutor', 'billing', 'academic', 'technical', 'other') |
| `subject` | `varchar(160)` | wajib |
| `status` | `varchar(20)` | wajib; CHECK status IN ('open', 'in_progress', 'waiting', 'resolved', 'closed'); default 'open' |
| `assigned_to` | `uuid` |  |
| `first_response_at` | `timestamptz` |  |
| `created_at` | `timestamptz` | wajib; default now() |
| `updated_at` | `timestamptz` | wajib; default now() |



## `ticket_messages`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `ticket_id` | `uuid` | FK -> tickets.id; wajib |
| `author_user_id` | `uuid` | wajib |
| `body` | `text` | wajib |
| `created_at` | `timestamptz` | wajib; default now() |



## `report_snapshots`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `report_type` | `varchar(40)` | wajib |
| `period` | `varchar(7)` | wajib; YYYY-MM |
| `branch_id` | `uuid` |  |
| `data` | `jsonb` | wajib |
| `incomplete_sources` | `text[]` | wajib; default '{}' |
| `generated_at` | `timestamptz` | wajib; default now() |

**Constraint:** `UNIQUE NULLS NOT DISTINCT (tenant_id, report_type, period, branch_id)`



## `report_exports`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `tenant_id` | `uuid` | wajib |
| `report_type` | `varchar(40)` | wajib |
| `params` | `jsonb` | wajib; default '{}' |
| `format` | `varchar(5)` | wajib; CHECK format IN ('xlsx', 'pdf') |
| `status` | `varchar(10)` | wajib; CHECK status IN ('queued', 'running', 'done', 'failed'); default 'queued' |
| `file_key` | `text` |  |
| `requested_by` | `uuid` | wajib |
| `created_at` | `timestamptz` | wajib; default now() |
| `finished_at` | `timestamptz` |  |



## `webhook_logs`

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | PK |
| `provider` | `varchar(20)` | wajib |
| `payload` | `jsonb` | wajib |
| `signature_valid` | `boolean` |  |
| `processed_at` | `timestamptz` |  |
| `error` | `text` |  |
| `received_at` | `timestamptz` | wajib; default now() |

