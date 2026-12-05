# 03 — Event Scheduling Service

Katalog resmi ada di `packages/contracts/src/events.js` (nama, penerbit, pelanggan, skema zod).
Amplop: `event_id, type, version, occurred_at, tenant_id, request_id, producer, data`. Exchange `arkela.events` (topic), queue `scheduling.events`.

## Event yang DITERBITKAN

Terbitkan hanya dengan `enqueueEvent(client, { producer: 'scheduling', type, tenantId, requestId, data })` di dalam transaksi yang sama dengan perubahan data.


### `job_order.opened`

Kapan: Tiket dipublikasikan (SCH-01).

| Field data | Tipe |
|---|---|
| `job_order_id` | uuid |
| `code` | string |
| `contract_id` | uuid |
| `eligible_tutor_ids` | uuid[] |

### `job_order.filled`

Kapan: Tentor ditetapkan (SCH-08).

| Field data | Tipe |
|---|---|
| `job_order_id` | uuid |
| `code` | string |
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `rejected_tutor_ids` | uuid[] |

### `schedule.confirmed`

Kapan: Jadwal dikunci (SCH-10).

| Field data | Tipe |
|---|---|
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `first_session_at` | datetime |
| `sessions_generated` | number |

### `session.generated`

Kapan: Sesi baru dibangkitkan (SCH-10, SCH-22, SCH-32).

| Field data | Tipe |
|---|---|
| `contract_id` | uuid |
| `session_ids` | uuid[] |

### `session.rescheduled`

Kapan: Sesi dipindah (SCH-14, SCH-18).

| Field data | Tipe |
|---|---|
| `old_session_id` | uuid |
| `new_session_id` | uuid |
| `contract_id` | uuid |
| `new_starts_at` | datetime |
| `new_tutor_id` | uuid |

### `session.cancelled`

Kapan: Sesi dibatalkan (SCH-16, SCH-24).

| Field data | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `cancelled_by` | enum(admin\|parent\|tutor\|system) |
| `reason` | string |

## Event yang DILANGGANI

Handler sudah disiapkan di `src/events/handlers.js` (status belum diimplementasikan = event dilewati dengan log peringatan).

| ID | Event | Dari | Tindakan |
|---|---|---|---|
| SCH-22 | `contract.created` | CRM & Contract Service | Upsert contract_snapshots. Bila tutor_id terisi & schedule_type fixed & status active: bangkitkan sesi sebanyak quota_total. |
| SCH-23 | `contract.updated` | CRM & Contract Service | Perbarui snapshot. Ganti tentor permanen: ubah tutor_id sesi scheduled mulai effective_from. |
| SCH-24 | `contract.cancelled` | CRM & Contract Service | Batalkan semua sesi scheduled/on_hold mendatang kontrak; tiket open -> cancelled. |
| SCH-25 | `tutor.status_changed` | User & Master Data Service | Tentor suspended/blocked: tandai lamaran submitted -> withdrawn; beri peringatan Admin atas sesi mendatang miliknya. |
| SCH-26 | `session.checked_in` | Attendance & Session Service | Status sesi scheduled -> ongoing (catat riwayat). |
| SCH-27 | `session.reported` | Attendance & Session Service | Status sesi -> reported (dari ongoing/done/no_show/disputed). |
| SCH-28 | `session.no_show` | Attendance & Session Service | Status sesi -> no_show. |
| SCH-29 | `attendance.disputed` | Attendance & Session Service | Status sesi -> disputed. |
| SCH-30 | `attendance.resolved` | Attendance & Session Service | approved -> reported; cancelled -> cancelled. |
| SCH-31 | `quota.exhausted` | Billing & Payment Service | Sesi scheduled berikutnya untuk kontrak/siswa tersebut -> on_hold (hard-lock). |
| SCH-32 | `invoice.paid` | Billing & Payment Service | Sesi on_hold kontrak tersebut -> scheduled; bangkitkan sesi tambahan sesuai kuota baru bila perlu. |
