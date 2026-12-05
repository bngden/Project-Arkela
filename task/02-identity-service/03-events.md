# 03 — Event Identity & Access Service

Katalog resmi ada di `packages/contracts/src/events.js` (nama, penerbit, pelanggan, skema zod).
Amplop: `event_id, type, version, occurred_at, tenant_id, request_id, producer, data`. Exchange `arkela.events` (topic), queue `identity.events`.

## Event yang DITERBITKAN

Terbitkan hanya dengan `enqueueEvent(client, { producer: 'identity', type, tenantId, requestId, data })` di dalam transaksi yang sama dengan perubahan data.


### `user.roles_changed`

Kapan: Peran/izin/cabang staf diubah (IDN-11, IDN-12).

| Field data | Tipe |
|---|---|
| `user_id` | uuid |
| `roles` | string[] |
| `token_version` | number |

### `user.deactivated`

Kapan: Akun dinonaktifkan (IDN-13).

| Field data | Tipe |
|---|---|
| `user_id` | uuid |
| `token_version` | number |

### `auth.otp_requested`

Kapan: OTP dibuat (IDN-02). Notification mengirim template N-01 kategori authentication.

| Field data | Tipe |
|---|---|
| `phone` | string |
| `code` | string |
| `expires_at` | datetime |

### `auth.magic_link_issued`

Kapan: Magic link dibuat (IDN-07).

| Field data | Tipe |
|---|---|
| `user_id` | uuid |
| `phone` | string |
| `url` | string |
| `expires_at` | datetime |

## Event yang DILANGGANI

Handler sudah disiapkan di `src/events/handlers.js` (status belum diimplementasikan = event dilewati dengan log peringatan).

| ID | Event | Dari | Tindakan |
|---|---|---|---|
| IDN-17 | `tenant.status_changed` | Tenant & Subscription Service | Bila status menjadi suspended/terminated: naikkan token_version semua user tenant (Redis) agar sesi berhenti; bila kembali active tidak perlu tindakan. |
| IDN-18 | `tutor.status_changed` | User & Master Data Service | Bila tentor menjadi blocked/archived: nonaktifkan user terkait, cabut refresh token, naikkan token_version. |
