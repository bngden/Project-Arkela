# 04 — Aturan Bisnis Tenant & Subscription Service

## Aturan

1. Slug unik global dan menjadi subdomain <slug>.arkela.id.
2. Tenant suspended: seluruh API operasional dijawab 403 TENANT_SUSPENDED oleh gateway; Web Company Profile menampilkan halaman pemeliharaan.
3. Tenant terminated: data disimpan 90 hari sebelum dihapus permanen (konfirmasi Super Admin).
4. Pada 80% batas paket Owner diberi notifikasi; pada 100% pembuatan entitas baru ditolak PLAN_LIMIT_REACHED.
5. Nomor invoice langganan: ARK/INV/{YYYY}/{MM}/{urut 5 digit}.
6. Upgrade di tengah periode prorata harian; downgrade berlaku periode berikutnya.

## Mesin status

Gunakan `assertTransition('<mesin>', from, to)` dari `@arkela/contracts`. Transisi lain ditolak `INVALID_STATE_TRANSITION`.


### `tenant`

| Dari | Boleh ke |
|---|---|
| `trial` | `active`, `terminated` |
| `active` | `past_due` |
| `past_due` | `active`, `suspended` |
| `suspended` | `active`, `terminated` |
| `terminated` | _final_ |

## Job terjadwal

| ID | Nama | Interval | Tugas |
|---|---|---|---|
| TNT-15 | `retry-owner-account` | 5 menit | Coba ulang pembuatan akun Owner untuk tenant owner_pending=true. |
| TNT-21 | `subscription-billing` | 1 jam | Terbitkan invoice langganan H-7; pengingat H-7/H-3/H-0/H+3/H+6; past_due saat lewat jatuh tempo; suspended setelah tenggang 7 hari; trial berakhir tanpa bayar +14 hari -> terminated. |
