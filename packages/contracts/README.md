# @arkela/contracts

Kontrak bersama antar-service — **sumber kebenaran tunggal**. Tidak berisi logika bisnis service mana pun.

| Berkas | Isi |
|---|---|
| `src/services.js` | Registry 9 service + gateway: nama, folder, port, database, pengguna DB, folder PRD, prefiks ID tugas |
| `src/roles.js` | `ROLES`, `PERMISSIONS`, `SERVICE_SCOPES`, `TOKEN_TYPES`, kelompok peran |
| `src/events.js` | `EVENTS`, skema zod payload, `PRODUCERS`, `SUBSCRIPTIONS`, `validateEvent()` |
| `src/errors.js` | `ERROR_CODES` (kode → status HTTP + pesan default) |
| `src/statuses.js` | Mesin status SRS Bab 7.2 + `assertTransition()` |
| `src/gateway-routes.js` | Tabel routing gateway + `matchGatewayRoute()` |

Perubahan hanya lewat PR berlabel `fondasi`; jalankan `npm test -w @arkela/contracts` dan `npm run check`.
