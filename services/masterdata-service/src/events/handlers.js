'use strict';

const { EVENTS } = require('@arkela/contracts');
const { notImplementedHandler } = require('@arkela/common');

/**
 * Handler event yang DILANGGANI User & Master Data Service.
 * Daftar event berasal dari SUBSCRIPTIONS.masterdata di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/04-masterdata-service/03-events.md
 */
function buildHandlers(deps) { // eslint-disable-line no-unused-vars
  return {
    // MDS-30 — Salin master global (jenjang & mapel default) ke tenant baru. Idempoten: lewati bila tenant sudah punya levels.
    [EVENTS.TENANT_CREATED]: notImplementedHandler('MDS-30'),
  };
}

module.exports = { buildHandlers };
