# 04 — Aturan Bisnis Payroll Service

## Aturan

1. Sesi tanpa evaluasi tidak masuk payroll (item baru dibuat saat session.reported).
2. Sesi disputed tidak masuk payroll sampai diputuskan.
3. Payroll approved hanya dikoreksi melalui penyesuaian periode berikutnya.
4. Total payroll = jumlah net fee sesi reported + transport + penyesuaian (kriteria penerimaan SRS).
5. Slip memuat periode, daftar sesi (tanggal, siswa, mapel, durasi), total, rekening tujuan tersamar.

## Mesin status

Gunakan `assertTransition('<mesin>', from, to)` dari `@arkela/contracts`. Transisi lain ditolak `INVALID_STATE_TRANSITION`.


### `payroll`

| Dari | Boleh ke |
|---|---|
| `draft` | `approved` |
| `approved` | `transferred` |
| `transferred` | _final_ |

## Job terjadwal

| ID | Nama | Interval | Tugas |
|---|---|---|---|
| PAY-16 | `close-payroll-period` | 1 jam | Pada tanggal tutup buku tenant: bentuk periode & payroll draf dari item pending; item sesi tanpa evaluasi tidak ada (dibawa otomatis ke periode berikutnya). |
