# 03 — Event Tenant & Subscription Service

Katalog resmi ada di `packages/contracts/src/events.js` (nama, penerbit, pelanggan, skema zod).
Amplop: `event_id, type, version, occurred_at, tenant_id, request_id, producer, data`. Exchange `arkela.events` (topic), queue `tenant.events`.

## Event yang DITERBITKAN

Terbitkan hanya dengan `enqueueEvent(client, { producer: 'tenant', type, tenantId, requestId, data })` di dalam transaksi yang sama dengan perubahan data.


### `tenant.created`

Kapan: Tenant baru tersimpan (TNT-01).

| Field data | Tipe |
|---|---|
| `tenant_id` | uuid |
| `slug` | string |
| `name` | string |
| `owner_user_id` | uuid \| null |
| `owner_email` | string |
| `owner_phone` | string \| null |
| `plan_code` | string |

### `tenant.status_changed`

Kapan: Status tenant berubah (TNT-03, TNT-05, job penagihan).

| Field data | Tipe |
|---|---|
| `tenant_id` | uuid |
| `from` | string |
| `to` | string |
| `reason` | string \| null (opsional) |

### `branch.updated`

Kapan: Data cabang berubah (TNT-08).

| Field data | Tipe |
|---|---|
| `branch_id` | uuid |
| `code` | string |
| `latitude` | number \| null |
| `longitude` | number \| null |

### `settings.updated`

Kapan: Kebijakan operasional berubah (TNT-11).

| Field data | Tipe |
|---|---|
| `branch_id` | uuid \| null |
| `keys` | string[] |

## Event yang DILANGGANI

Handler sudah disiapkan di `src/events/handlers.js` (status belum diimplementasikan = event dilewati dengan log peringatan).

_Tidak ada._
