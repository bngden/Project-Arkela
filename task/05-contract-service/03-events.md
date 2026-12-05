# 03 — Event CRM & Contract Service

Katalog resmi ada di `packages/contracts/src/events.js` (nama, penerbit, pelanggan, skema zod).
Amplop: `event_id, type, version, occurred_at, tenant_id, request_id, producer, data`. Exchange `arkela.events` (topic), queue `contract.events`.

## Event yang DITERBITKAN

Terbitkan hanya dengan `enqueueEvent(client, { producer: 'contract', type, tenantId, requestId, data })` di dalam transaksi yang sama dengan perubahan data.


### `lead.converted`

Kapan: Prospek dikonversi (CRM-04).

| Field data | Tipe |
|---|---|
| `lead_id` | uuid |
| `family_id` | uuid |
| `student_ids` | uuid[] |

### `contract.created`

Kapan: Kontrak tersimpan (CRM-07, CRM-05). Payload memuat snapshot harga, jadwal, reference_point.

| Field data | Tipe |
|---|---|
| `contract_id` | uuid |
| `code` | string |
| `branch_id` | uuid |
| `branch_code` | string |
| `family_id` | uuid |
| `student_ids` | uuid[] |
| `subject_ids` | uuid[] |
| `package_id` | uuid |
| `tutor_id` | uuid \| null |
| `mode` | enum(home_visit\|branch\|online) |
| `is_trial` | boolean |
| `family_address_id` | uuid \| null |
| `room_id` | uuid \| null |
| `meeting_url` | string \| null |
| `reference_point` | object \| null |
| `session_duration_min` | number |
| `quota_total` | number |
| `price_per_session` | number |
| `tutor_fee_per_session` | number |
| `transport_fee` | number |
| `transport_billing` | enum(charge_parent\|pay_tutor\|both\|none) |
| `registration_fee` | number |
| `schedule_type` | enum(fixed\|tentative) |
| `schedule` | object[] |
| `schedule_preference` | string \| null |
| `start_date` | string |
| `status` | string |

### `contract.updated`

Kapan: Tentor permanen/harga/jadwal berubah (CRM-10).

| Field data | Tipe |
|---|---|
| `contract_id` | uuid |
| `changes` | record |
| `effective_from` | string \| null |

### `contract.cancelled`

Kapan: Kontrak dibatalkan (CRM-11).

| Field data | Tipe |
|---|---|
| `contract_id` | uuid |
| `reason` | string |

### `contract.status_changed`

Kapan: Setiap transisi status kontrak.

| Field data | Tipe |
|---|---|
| `contract_id` | uuid |
| `from` | string |
| `to` | string |

## Event yang DILANGGANI

Handler sudah disiapkan di `src/events/handlers.js` (status belum diimplementasikan = event dilewati dengan log peringatan).

| ID | Event | Dari | Tindakan |
|---|---|---|---|
| CRM-14 | `job_order.filled` | Scheduling Service | Isi contracts.tutor_id; status open -> tentative (jadwal tentatif) atau tetap menunggu schedule.confirmed. Catat riwayat status; terbitkan contract.status_changed. |
| CRM-15 | `schedule.confirmed` | Scheduling Service | Status kontrak -> active. |
| CRM-16 | `invoice.paid` | Billing & Payment Service | Bila kontrak paused karena hard-lock -> active. |
| CRM-17 | `quota.exhausted` | Billing & Payment Service | Bila ada invoice perpanjangan belum lunas -> paused (mode hard-lock). |
