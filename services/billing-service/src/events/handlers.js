'use strict';

const { EVENTS } = require('@arkela/contracts');
const contracts = require('./contracts');

/**
 * Handler event yang DILANGGANI Billing & Payment Service.
 * Daftar event berasal dari SUBSCRIPTIONS.billing di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/08-billing-service/03-events.md
 */
function buildHandlers(deps) {
  return {
    // BIL-16 — Upsert billing_contracts. Bila bukan trial berbayar 0: buat invoice awal (paket + pendaftaran + transport bila charge_parent) lalu issue. Kuota awal dikredit saat invoice lunas.
    [EVENTS.CONTRACT_CREATED]: contracts.created,
    // BIL-17 — Perbarui snapshot harga untuk invoice berikutnya.
    [EVENTS.CONTRACT_UPDATED]: contracts.updated,
    // BIL-18 — Void invoice draf/issued yang belum dibayar sama sekali untuk kontrak tersebut.
    [EVENTS.CONTRACT_CANCELLED]: contracts.cancelled,
    // BIL-19 — Debit 1 kuota per siswa berstatus present/absent (sick/permitted tidak, kecuali kebijakan). UNIQUE(ref, siswa, reason) menjamin sekali. Bila saldo == ambang kritis -> invoice perpanjangan + quota.critical. Bila saldo 0 dan invoice belum lunas -> quota.exhausted.
    [EVENTS.SESSION_REPORTED]: contracts.session(deps),
    // BIL-20 — Kredit kembali kuota yang terpotong untuk sesi tersebut (reason dispute_reversal).
    [EVENTS.ATTENDANCE_DISPUTED]: contracts.session(deps),
    // BIL-21 — approved -> debit ulang (reason session); cancelled -> tidak ada tindakan.
    [EVENTS.ATTENDANCE_RESOLVED]: contracts.session(deps),
  };
}

module.exports = { buildHandlers };
