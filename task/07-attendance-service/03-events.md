# 03 — Event Attendance & Session Service

Katalog resmi ada di `packages/contracts/src/events.js` (nama, penerbit, pelanggan, skema zod).
Amplop: `event_id, type, version, occurred_at, tenant_id, request_id, producer, data`. Exchange `arkela.events` (topic), queue `attendance.events`.

## Event yang DITERBITKAN

Terbitkan hanya dengan `enqueueEvent(client, { producer: 'attendance', type, tenantId, requestId, data })` di dalam transaksi yang sama dengan perubahan data.


### `session.checked_in`

Kapan: Check-in diterima (ATT-01).

| Field data | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `mode` | enum(home_visit\|branch\|online) |
| `checked_in_at` | datetime |
| `anomaly_flags` | string[] |

### `session.checked_out`

Kapan: Check-out (ATT-02, job auto check-out).

| Field data | Tipe |
|---|---|
| `session_id` | uuid |
| `checked_out_at` | datetime |
| `actual_duration_min` | number |

### `session.reported`

Kapan: Evaluasi dikirim (ATT-03). Payload memuat status kehadiran tiap siswa.

| Field data | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `branch_id` | uuid |
| `mode` | enum(home_visit\|branch\|online) |
| `is_substitution` | boolean |
| `starts_at` | datetime |
| `actual_duration_min` | number |
| `reported_at` | datetime |
| `students` | object[] |

### `session.no_show`

Kapan: Tidak ada check-in sampai jam selesai + 2 jam (job ATT-13).

| Field data | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `tutor_id` | uuid |

### `attendance.disputed`

Kapan: Presensi anomali ditolak (ATT-07).

| Field data | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `student_ids` | uuid[] |
| `reason` | string |

### `attendance.resolved`

Kapan: Sengketa diputuskan (ATT-07).

| Field data | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `decision` | enum(approved\|cancelled) |

## Event yang DILANGGANI

Handler sudah disiapkan di `src/events/handlers.js` (status belum diimplementasikan = event dilewati dengan log peringatan).

| ID | Event | Dari | Tindakan |
|---|---|---|---|
| ATT-11 | `session.rescheduled` | Scheduling Service | Bila session_run lama ada & belum check-in: tandai cancelled. |
| ATT-12 | `session.cancelled` | Scheduling Service | Tandai session_run (bila ada) cancelled; tolak check-in berikutnya. |
