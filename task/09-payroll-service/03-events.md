# 03 — Event Payroll Service

Katalog resmi ada di `packages/contracts/src/events.js` (nama, penerbit, pelanggan, skema zod).
Amplop: `event_id, type, version, occurred_at, tenant_id, request_id, producer, data`. Exchange `arkela.events` (topic), queue `payroll.events`.

## Event yang DITERBITKAN

Terbitkan hanya dengan `enqueueEvent(client, { producer: 'payroll', type, tenantId, requestId, data })` di dalam transaksi yang sama dengan perubahan data.


### `payroll.approved`

Kapan: Owner menyetujui (PAY-04).

| Field data | Tipe |
|---|---|
| `period_id` | uuid |
| `payroll_ids` | uuid[] |
| `tutor_ids` | uuid[] |

### `payroll.transferred`

Kapan: Ditandai transfer (PAY-05).

| Field data | Tipe |
|---|---|
| `period_id` | uuid |
| `payroll_ids` | uuid[] |

## Event yang DILANGGANI

Handler sudah disiapkan di `src/events/handlers.js` (status belum diimplementasikan = event dilewati dengan log peringatan).

| ID | Event | Dari | Tindakan |
|---|---|---|---|
| PAY-11 | `contract.created` | CRM & Contract Service | Simpan fee_snapshots (tutor_fee_per_session, transport_fee, transport_billing, mode) effective_from = start_date. |
| PAY-12 | `contract.updated` | CRM & Contract Service | Bila net fee/transport berubah: tambah baris fee_snapshots baru dengan effective_from. |
| PAY-13 | `session.reported` | Attendance & Session Service | Buat payroll_items (pending) untuk tutor_id pada event: fee = snapshot berlaku saat starts_at; transport bila home_visit & transport_billing pay_tutor/both. UNIQUE session_id. |
| PAY-14 | `attendance.disputed` | Attendance & Session Service | Item sesi -> on_hold (tidak masuk payroll). |
| PAY-15 | `attendance.resolved` | Attendance & Session Service | approved -> pending kembali; cancelled -> hapus item yang belum masuk payroll approved. |
