# 04 — Aturan Bisnis Attendance & Session Service

## Aturan

1. Radius geofence default 200 m (50-1.000 m), toleransi akurasi 100 m, check-in paling awal 30 menit, batas telat 10 menit (SRS Tabel kebijakan).
2. Check-in di luar radius tetap diterima dengan alasan + flag OUT_OF_RADIUS untuk ditinjau.
3. Heuristik GPS palsu PWA hanya menandai, tidak memblokir (MVP).
4. Satu kali kirim evaluasi = tepat satu event session.reported (Idempotency-Key + UNIQUE session_reports.session_id).
5. Status Sakit/Izin tidak memotong kuota secara bawaan (diputuskan Billing).
6. Durasi aktual < 80% durasi kontrak -> flag durasi kurang.
7. Foto & dokumen hanya diakses via signed URL maks. 15 menit (NFR-12).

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

## Job terjadwal

| ID | Nama | Interval | Tugas |
|---|---|---|---|
| ATT-13 | `detect-no-show-and-auto-checkout` | 10 menit | Sesi tanpa check-in sampai selesai+2 jam -> no_show (perlu daftar sesi dari Scheduling /internal); ongoing tanpa check-out 2 jam setelah selesai -> AUTO_CHECKOUT. |
| ATT-14 | `pending-evaluation-reminder` | 30 menit | Sesi done tanpa evaluasi melewati batas (default 24 jam) -> notifikasi N-12. |
| ATT-15 | `unreviewed-anomaly-alert` | 1 jam | Anomali belum diputuskan 72 jam -> peringatan merah dasbor Manajer. |
