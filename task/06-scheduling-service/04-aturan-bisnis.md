# 04 — Aturan Bisnis Scheduling Service

## Aturan

1. Bentrok tentor: dua sesi tumpang tindih, atau jarak antar-sesi < jeda perjalanan (default 30 menit) bila lokasi berbeda.
2. Bentrok ruangan & siswa: rentang waktu tumpang tindih.
3. Sesi mode Di Cabang di luar jam operasional cabang ditolak.
4. Sesi di luar ketersediaan tentor diperbolehkan dengan peringatan + konfirmasi (confirm_outside_availability=true).
5. Exclusion constraint DB adalah pertahanan terakhir; galat 23P01 diubah otomatis menjadi SCHEDULE_CONFLICT oleh errorHandler.
6. Satu tentor hanya melamar sekali per tiket; dapat menarik lamaran selama tiket open.
7. Tentor tidak memenuhi syarat (gender, kompetensi, area) tidak pernah melihat tiket.
8. Sesi on_hold tidak dapat di-check-in (ditegakkan Attendance via /internal/sessions/:id).

## Mesin status

Gunakan `assertTransition('<mesin>', from, to)` dari `@arkela/contracts`. Transisi lain ditolak `INVALID_STATE_TRANSITION`.


### `session`

| Dari | Boleh ke |
|---|---|
| `scheduled` | `ongoing`, `cancelled`, `rescheduled`, `on_hold`, `no_show` |
| `on_hold` | `scheduled`, `cancelled` |
| `ongoing` | `done` |
| `done` | `reported` |
| `reported` | `disputed` |
| `disputed` | `reported`, `cancelled` |
| `no_show` | `reported`, `cancelled` |
| `rescheduled` | _final_ |
| `cancelled` | _final_ |

### `job_order`

| Dari | Boleh ke |
|---|---|
| `open` | `filled`, `expired`, `cancelled` |
| `filled` | _final_ |
| `expired` | _final_ |
| `cancelled` | _final_ |

### `job_application`

| Dari | Boleh ke |
|---|---|
| `submitted` | `accepted`, `rejected`, `withdrawn` |
| `accepted` | _final_ |
| `rejected` | _final_ |
| `withdrawn` | _final_ |

## Job terjadwal

| ID | Nama | Interval | Tugas |
|---|---|---|---|
| SCH-33 | `expire-job-orders` | 15 menit | Tiket open melewati apply_deadline -> expired. |
| SCH-34 | `roll-monthly-sessions` | 1 hari | Kontrak skema bulanan: bangkitkan sesi 4 minggu ke depan secara bergulir. |
