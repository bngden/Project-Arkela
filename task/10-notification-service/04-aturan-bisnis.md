# 04 — Aturan Bisnis Notification & Reporting Service

## Aturan

1. Pesan proaktif WhatsApp wajib template yang disetujui Meta (SRS Bab 2.5).
2. Kuota WA habis: OTP & laporan sesi tetap dikirim (ditagih kelebihan), broadcast ditahan (FR-SA-03).
3. Penerima opt-out dikecualikan dari broadcast.
4. Gagal kirim 3x -> cadangan email untuk Owner/Admin; status gagal tampil di dasbor (SRS Tabel 10.1).
5. Agregasi TIDAK membaca database layanan lain; hanya endpoint /internal/stats/* dengan token layanan scope reports:read.
6. Tiket: kategori jadwal, tentor, tagihan, akademik, teknis, lainnya; SLA respons pertama 4 jam kerja.

## Mesin status

Gunakan `assertTransition('<mesin>', from, to)` dari `@arkela/contracts`. Transisi lain ditolak `INVALID_STATE_TRANSITION`.


### `ticket`

| Dari | Boleh ke |
|---|---|
| `open` | `in_progress`, `resolved` |
| `in_progress` | `waiting`, `resolved` |
| `waiting` | `in_progress`, `resolved` |
| `resolved` | `closed`, `in_progress` |
| `closed` | _final_ |

## Job terjadwal

| ID | Nama | Interval | Tugas |
|---|---|---|---|
| NTF-29 | `dispatch-outbound-messages` | 5 detik | Kirim outbound_messages queued ke BSP/email (retry 3x, backoff), perbarui status. |
| NTF-30 | `daily-reminders` | 1 jam | N-05 pengingat H-1 (jam pengingat harian) - ambil sesi besok dari Scheduling /internal. |
| NTF-31 | `monthly-owner-report` | 1 jam | Tanggal 1 pukul 06.00 waktu tenant: laporan bulanan + ringkasan WA ke Owner. |
