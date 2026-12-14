'use strict';

const { EVENTS } = require('@arkela/contracts');
const { saveFee, report, dispute } = require('./fees');

/**
 * Handler event yang DILANGGANI Payroll Service.
 * Daftar event berasal dari SUBSCRIPTIONS.payroll di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/09-payroll-service/03-events.md
 */
function buildHandlers() {
  return {
    // PAY-11 — Simpan fee_snapshots (tutor_fee_per_session, transport_fee, transport_billing, mode) effective_from = start_date.
    [EVENTS.CONTRACT_CREATED]: saveFee,
    // PAY-12 — Bila net fee/transport berubah: tambah baris fee_snapshots baru dengan effective_from.
    [EVENTS.CONTRACT_UPDATED]: saveFee,
    // PAY-13 — Buat payroll_items (pending) untuk tutor_id pada event: fee = snapshot berlaku saat starts_at; transport bila home_visit & transport_billing pay_tutor/both. UNIQUE session_id.
    [EVENTS.SESSION_REPORTED]: report,
    // PAY-14 — Item sesi -> on_hold (tidak masuk payroll).
    [EVENTS.ATTENDANCE_DISPUTED]: dispute,
    // PAY-15 — approved -> pending kembali; cancelled -> hapus item yang belum masuk payroll approved.
    [EVENTS.ATTENDANCE_RESOLVED]: dispute,
  };
}

module.exports = { buildHandlers };
