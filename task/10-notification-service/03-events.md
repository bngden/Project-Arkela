# 03 — Event Notification & Reporting Service

Katalog resmi ada di `packages/contracts/src/events.js` (nama, penerbit, pelanggan, skema zod).
Amplop: `event_id, type, version, occurred_at, tenant_id, request_id, producer, data`. Exchange `arkela.events` (topic), queue `notification.events`.

## Event yang DITERBITKAN

Terbitkan hanya dengan `enqueueEvent(client, { producer: 'notification', type, tenantId, requestId, data })` di dalam transaksi yang sama dengan perubahan data.


### `message.failed`

Kapan: Pesan gagal setelah 3 retry.

| Field data | Tipe |
|---|---|
| `message_id` | uuid |
| `notification_code` | string |
| `channel` | string |
| `error` | string |

### `report.generated`

Kapan: Laporan/ekspor selesai.

| Field data | Tipe |
|---|---|
| `report_id` | uuid |
| `report_type` | string |
| `period` | string |

## Event yang DILANGGANI

Handler sudah disiapkan di `src/events/handlers.js` (status belum diimplementasikan = event dilewati dengan log peringatan).

| ID | Event | Dari | Tindakan |
|---|---|---|---|
| NTF-14 | `auth.otp_requested` | Identity & Access Service | N-01 OTP via template authentication ke nomor tentor (prioritas tinggi, tetap terkirim walau kuota habis). |
| NTF-15 | `auth.magic_link_issued` | Identity & Access Service | Kirim magic link via WhatsApp. |
| NTF-16 | `tenant.created` | Tenant & Subscription Service | Undangan aktivasi Owner via email + WhatsApp. tenant_id event = tenant baru. |
| NTF-17 | `job_order.opened` | Scheduling Service | N-09 push/in-app ke eligible_tutor_ids. |
| NTF-18 | `job_order.filled` | Scheduling Service | N-10 ke tentor terpilih & pelamar lain. |
| NTF-19 | `schedule.confirmed` | Scheduling Service | Jadwal baru ke tentor & orang tua. |
| NTF-20 | `session.rescheduled` | Scheduling Service | N-11 perubahan jadwal ke orang tua & tentor. |
| NTF-21 | `session.cancelled` | Scheduling Service | Pemberitahuan pembatalan ke pihak terkait. |
| NTF-22 | `session.checked_in` | Attendance & Session Service | N-02 Tentor Tiba ke orang tua (hanya mode home_visit). |
| NTF-23 | `session.reported` | Attendance & Session Service | N-03 laporan sesi per siswa ke orang tua (< 2 menit, NFR-04); N-04 bila attendance=absent. |
| NTF-24 | `invoice.issued` | Billing & Payment Service | N-06 invoice + tautan bayar ke orang tua. |
| NTF-25 | `invoice.overdue` | Billing & Payment Service | N-07 pengingat jatuh tempo. |
| NTF-26 | `invoice.paid` | Billing & Payment Service | N-08 kuitansi digital. |
| NTF-27 | `quota.critical` | Billing & Payment Service | N-06 notifikasi in-app Admin (kuota kritis). |
| NTF-28 | `payroll.approved` | Payroll Service | N-13 slip gaji terbit ke setiap tentor (push + WA). |
