'use strict';

const { EVENTS } = require('@arkela/contracts');
const { notImplementedHandler } = require('@arkela/common');

/**
 * Handler event yang DILANGGANI Billing & Payment Service.
 * Daftar event berasal dari SUBSCRIPTIONS.billing di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/08-billing-service/03-events.md
 */
function buildHandlers(deps) { // eslint-disable-line no-unused-vars
  return {
    // BIL-16 — Upsert billing_contracts. Bila bukan trial berbayar 0: buat invoice awal (paket + pendaftaran + transport bila charge_parent) lalu issue. Kuota awal dikredit saat invoice lunas.
    [EVENTS.CONTRACT_CREATED]: notImplementedHandler('BIL-16'),
    // BIL-17 — Perbarui snapshot harga untuk invoice berikutnya.
    [EVENTS.CONTRACT_UPDATED]: notImplementedHandler('BIL-17'),
    // BIL-18 — Void invoice draf/issued yang belum dibayar sama sekali untuk kontrak tersebut.
    [EVENTS.CONTRACT_CANCELLED]: notImplementedHandler('BIL-18'),
    // BIL-19 — Debit 1 kuota per siswa berstatus present/absent (sick/permitted tidak, kecuali kebijakan). UNIQUE(ref, siswa, reason) menjamin sekali. Bila saldo == ambang kritis -> invoice perpanjangan + quota.critical. Bila saldo 0 dan invoice belum lunas -> quota.exhausted.
    [EVENTS.SESSION_REPORTED]: notImplementedHandler('BIL-19'),
    // BIL-20 — Kredit kembali kuota yang terpotong untuk sesi tersebut (reason dispute_reversal).
    [EVENTS.ATTENDANCE_DISPUTED]: notImplementedHandler('BIL-20'),
    // BIL-21 — approved -> debit ulang (reason session); cancelled -> tidak ada tindakan.
    [EVENTS.ATTENDANCE_RESOLVED]: notImplementedHandler('BIL-21'),
  };
}

module.exports = { buildHandlers };
