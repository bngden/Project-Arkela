# 03 — Event Billing & Payment Service

Katalog resmi ada di `packages/contracts/src/events.js` (nama, penerbit, pelanggan, skema zod).
Amplop: `event_id, type, version, occurred_at, tenant_id, request_id, producer, data`. Exchange `arkela.events` (topic), queue `billing.events`.

## Event yang DITERBITKAN

Terbitkan hanya dengan `enqueueEvent(client, { producer: 'billing', type, tenantId, requestId, data })` di dalam transaksi yang sama dengan perubahan data.


### `invoice.issued`

Kapan: Invoice terbit (BIL-05, BIL-16, BIL-19, job bulanan).

| Field data | Tipe |
|---|---|
| `invoice_id` | uuid |
| `number` | string |
| `family_id` | uuid |
| `contract_id` | uuid \| null |
| `total` | number |
| `due_date` | string |
| `pay_url` | string \| null |

### `invoice.overdue`

Kapan: Invoice lewat jatuh tempo (job BIL-22).

| Field data | Tipe |
|---|---|
| `invoice_id` | uuid |
| `number` | string |
| `family_id` | uuid |
| `days_overdue` | number |

### `invoice.paid`

Kapan: Invoice lunas (BIL-07, BIL-10).

| Field data | Tipe |
|---|---|
| `invoice_id` | uuid |
| `number` | string |
| `family_id` | uuid |
| `contract_id` | uuid \| null |
| `student_ids` | uuid[] |
| `quota_added` | number |
| `receipt_id` | uuid \| null |

### `payment.received`

Kapan: Setiap pembayaran tercatat.

| Field data | Tipe |
|---|---|
| `payment_id` | uuid |
| `invoice_id` | uuid |
| `amount` | number |
| `method` | enum(manual_transfer\|midtrans) |

### `quota.critical`

Kapan: Saldo kuota mencapai ambang (default 2).

| Field data | Tipe |
|---|---|
| `contract_id` | uuid |
| `student_id` | uuid |
| `balance` | number |
| `threshold` | number |

### `quota.exhausted`

Kapan: Saldo 0 dan perpanjangan belum lunas (hard-lock).

| Field data | Tipe |
|---|---|
| `contract_id` | uuid |
| `student_id` | uuid |
| `balance` | number |
| `unpaid_invoice_id` | uuid \| null |

## Event yang DILANGGANI

Handler sudah disiapkan di `src/events/handlers.js` (status belum diimplementasikan = event dilewati dengan log peringatan).

| ID | Event | Dari | Tindakan |
|---|---|---|---|
| BIL-16 | `contract.created` | CRM & Contract Service | Upsert billing_contracts. Bila bukan trial berbayar 0: buat invoice awal (paket + pendaftaran + transport bila charge_parent) lalu issue. Kuota awal dikredit saat invoice lunas. |
| BIL-17 | `contract.updated` | CRM & Contract Service | Perbarui snapshot harga untuk invoice berikutnya. |
| BIL-18 | `contract.cancelled` | CRM & Contract Service | Void invoice draf/issued yang belum dibayar sama sekali untuk kontrak tersebut. |
| BIL-19 | `session.reported` | Attendance & Session Service | Debit 1 kuota per siswa berstatus present/absent (sick/permitted tidak, kecuali kebijakan). UNIQUE(ref, siswa, reason) menjamin sekali. Bila saldo == ambang kritis -> invoice perpanjangan + quota.critical. Bila saldo 0 dan invoice belum lunas -> quota.exhausted. |
| BIL-20 | `attendance.disputed` | Attendance & Session Service | Kredit kembali kuota yang terpotong untuk sesi tersebut (reason dispute_reversal). |
| BIL-21 | `attendance.resolved` | Attendance & Session Service | approved -> debit ulang (reason session); cancelled -> tidak ada tindakan. |
