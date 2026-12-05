# 04 — Aturan Bisnis CRM & Contract Service

## Aturan

1. Kode kontrak {KODE_CABANG}-{YYMM}-{urut 4 digit}, unik per tenant, berurutan per cabang per bulan (tabel contract_code_sequences).
2. Validasi bentrok wajib sebelum simpan (FR-ADM-09 aturan 3).
3. Kontrak multi-siswa = satu sesi bersama; presensi, evaluasi, kuota dihitung per siswa.
4. Mode online: transport_fee = 0 dan tidak dapat diubah; meeting_url wajib.
5. Mode branch: room_id wajib. Mode home_visit: family_address_id wajib.
6. Harga berbeda dari paket wajib custom_price_reason.
7. Atribusi sumber prospek tetap tersimpan untuk laporan efektivitas iklan.

## Mesin status

Gunakan `assertTransition('<mesin>', from, to)` dari `@arkela/contracts`. Transisi lain ditolak `INVALID_STATE_TRANSITION`.


### `lead`

| Dari | Boleh ke |
|---|---|
| `new` | `contacted`, `lost` |
| `contacted` | `trial`, `negotiation`, `converted`, `lost` |
| `trial` | `negotiation`, `converted`, `lost` |
| `negotiation` | `converted`, `lost` |
| `converted` | _final_ |
| `lost` | _final_ |

### `contract`

| Dari | Boleh ke |
|---|---|
| `draft` | `open`, `tentative`, `active`, `cancelled` |
| `open` | `tentative`, `active`, `cancelled` |
| `tentative` | `active`, `cancelled` |
| `active` | `paused`, `completed`, `cancelled` |
| `paused` | `active`, `cancelled` |
| `completed` | _final_ |
| `cancelled` | _final_ |

## Job terjadwal

| ID | Nama | Interval | Tugas |
|---|---|---|---|
| CRM-18 | `lead-follow-up-reminder` | 1 jam | Prospek tanpa perubahan status 3 hari -> pengingat follow up (notifikasi in-app Admin). |
| CRM-19 | `complete-idle-contracts` | 1 hari | Kontrak dengan kuota habis & tidak diperpanjang 14 hari, atau end_date lewat -> completed. |
