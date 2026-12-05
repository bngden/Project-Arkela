# 04 — Aturan Bisnis Billing & Payment Service

## Aturan

1. Saldo kuota tidak pernah diubah langsung; selalu lewat baris quota_ledgers (delta, balance_after). Saldo = jumlah delta.
2. Nomor invoice/kuitansi berurutan tanpa celah per cabang per bulan (tabel document_sequences, SELECT ... FOR UPDATE).
3. Uang transport hanya menjadi item bila mode home_visit dan transport_billing charge_parent/both.
4. Pengingat jatuh tempo H-1, H-0, H+3 (FR-ADM-17).
5. Webhook yang sama diterima dua kali tidak membuat pembayaran ganda.
6. Nominal uang bigint Rupiah tanpa desimal.

## Mesin status

Gunakan `assertTransition('<mesin>', from, to)` dari `@arkela/contracts`. Transisi lain ditolak `INVALID_STATE_TRANSITION`.


### `invoice`

| Dari | Boleh ke |
|---|---|
| `draft` | `issued`, `void` |
| `issued` | `partially_paid`, `paid`, `overdue`, `void` |
| `partially_paid` | `paid`, `overdue` |
| `overdue` | `partially_paid`, `paid`, `void` |
| `paid` | _final_ |
| `void` | _final_ |

## Job terjadwal

| ID | Nama | Interval | Tugas |
|---|---|---|---|
| BIL-22 | `invoice-reminders-and-overdue` | 1 jam | Pengingat jatuh tempo H-1, H-0, H+3; status overdue + invoice.overdue. |
| BIL-23 | `monthly-invoices` | 1 jam | Tanggal 1 (zona tenant): invoice bulanan skema monthly berdasarkan jumlah sesi terjadwal bulan itu. |
| BIL-24 | `midtrans-reconciliation` | 1 hari | Cek status transaksi pending > 1 jam ke Midtrans (webhook hilang). |
