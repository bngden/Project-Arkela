'use strict';

const { EVENTS } = require('@arkela/contracts');
const service = require('./events.service');

/**
 * Handler event yang DILANGGANI CRM & Contract Service.
 * Daftar event berasal dari SUBSCRIPTIONS.contract di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/05-contract-service/03-events.md
 */
function buildHandlers(deps) {
  return {
    // CRM-14 — Isi contracts.tutor_id; status open -> tentative (jadwal tentatif) atau tetap menunggu schedule.confirmed. Catat riwayat status; terbitkan contract.status_changed.
    [EVENTS.JOB_ORDER_FILLED]: (event, context) => service.handleJobOrderFilled(deps, event, context),
    // CRM-15 — Status kontrak -> active.
    [EVENTS.SCHEDULE_CONFIRMED]: (event, context) => service.handleScheduleConfirmed(deps, event, context),
    // CRM-16 — Bila kontrak paused karena hard-lock -> active.
    [EVENTS.INVOICE_PAID]: (event, context) => service.handleInvoicePaid(deps, event, context),
    // CRM-17 — Bila ada invoice perpanjangan belum lunas -> paused (mode hard-lock).
    [EVENTS.QUOTA_EXHAUSTED]: (event, context) => service.handleQuotaExhausted(deps, event, context),
  };
}

module.exports = { buildHandlers };
