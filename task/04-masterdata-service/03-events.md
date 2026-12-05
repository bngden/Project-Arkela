# 03 — Event User & Master Data Service

Katalog resmi ada di `packages/contracts/src/events.js` (nama, penerbit, pelanggan, skema zod).
Amplop: `event_id, type, version, occurred_at, tenant_id, request_id, producer, data`. Exchange `arkela.events` (topic), queue `masterdata.events`.

## Event yang DITERBITKAN

Terbitkan hanya dengan `enqueueEvent(client, { producer: 'masterdata', type, tenantId, requestId, data })` di dalam transaksi yang sama dengan perubahan data.


### `tutor.status_changed`

Kapan: Status tentor berubah (MDS-05).

| Field data | Tipe |
|---|---|
| `tutor_id` | uuid |
| `user_id` | uuid \| null |
| `from` | string |
| `to` | string |

### `student.created`

Kapan: Siswa baru (MDS-13, MDS-27).

| Field data | Tipe |
|---|---|
| `student_id` | uuid |
| `family_id` | uuid |

### `package.updated`

Kapan: Paket diubah (MDS-19).

| Field data | Tipe |
|---|---|
| `package_id` | uuid |

## Event yang DILANGGANI

Handler sudah disiapkan di `src/events/handlers.js` (status belum diimplementasikan = event dilewati dengan log peringatan).

| ID | Event | Dari | Tindakan |
|---|---|---|---|
| MDS-30 | `tenant.created` | Tenant & Subscription Service | Salin master global (jenjang & mapel default) ke tenant baru. Idempoten: lewati bila tenant sudah punya levels. |
