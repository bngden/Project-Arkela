# 04 — Aturan Bisnis User & Master Data Service

## Aturan

1. Tentor dan keluarga terikat ke tenant, bukan ke satu cabang (SRS Bab 2.2).
2. Tiket Bursa tidak pernah menampilkan alamat lengkap, nama siswa, atau nomor orang tua; hanya kecamatan dan jenjang.
3. Data sensitif (NIK, rekening, catatan medis) dienkripsi tingkat kolom (NFR-08); kolom berakhiran _enc.
4. Koordinat disimpan sebagai geography(Point, 4326) PostGIS (SRS Bab 9.1).
5. Akun siswa < 13 tahun hanya dapat diaktifkan oleh orang tua (SRS Tabel 3.2).

## Mesin status

Gunakan `assertTransition('<mesin>', from, to)` dari `@arkela/contracts`. Transisi lain ditolak `INVALID_STATE_TRANSITION`.


### `tutor`

| Dari | Boleh ke |
|---|---|
| `pending` | `approved`, `blocked` |
| `approved` | `suspended`, `blocked`, `archived` |
| `suspended` | `approved`, `blocked` |
| `blocked` | _final_ |
| `archived` | _final_ |

## Job terjadwal

_Tidak ada._
