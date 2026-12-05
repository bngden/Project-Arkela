'use strict';

const { EVENTS } = require('@arkela/contracts');
const { notImplementedHandler } = require('@arkela/common');

/**
 * Handler event yang DILANGGANI Payroll Service.
 * Daftar event berasal dari SUBSCRIPTIONS.payroll di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/09-payroll-service/03-events.md
 */
function buildHandlers(deps) { // eslint-disable-line no-unused-vars
  return {
    // PAY-11 — Simpan fee_snapshots (tutor_fee_per_session, transport_fee, transport_billing, mode) effective_from = start_date.
    [EVENTS.CONTRACT_CREATED]: notImplementedHandler('PAY-11'),
    // PAY-12 — Bila net fee/transport berubah: tambah baris fee_snapshots baru dengan effective_from.
    [EVENTS.CONTRACT_UPDATED]: notImplementedHandler('PAY-12'),
    // PAY-13 — Buat payroll_items (pending) untuk tutor_id pada event: fee = snapshot berlaku saat starts_at; transport bila home_visit & transport_billing pay_tutor/both. UNIQUE session_id.
    [EVENTS.SESSION_REPORTED]: notImplementedHandler('PAY-13'),
    // PAY-14 — Item sesi -> on_hold (tidak masuk payroll).
    [EVENTS.ATTENDANCE_DISPUTED]: notImplementedHandler('PAY-14'),
    // PAY-15 — approved -> pending kembali; cancelled -> hapus item yang belum masuk payroll approved.
    [EVENTS.ATTENDANCE_RESOLVED]: notImplementedHandler('PAY-15'),
  };
}

module.exports = { buildHandlers };
