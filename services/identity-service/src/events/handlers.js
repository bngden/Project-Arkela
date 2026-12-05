'use strict';

const { EVENTS } = require('@arkela/contracts');
const { notImplementedHandler } = require('@arkela/common');

/**
 * Handler event yang DILANGGANI Identity & Access Service.
 * Daftar event berasal dari SUBSCRIPTIONS.identity di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/02-identity-service/03-events.md
 */
function buildHandlers(deps) { // eslint-disable-line no-unused-vars
  return {
    // IDN-17 — Bila status menjadi suspended/terminated: naikkan token_version semua user tenant (Redis) agar sesi berhenti; bila kembali active tidak perlu tindakan.
    [EVENTS.TENANT_STATUS_CHANGED]: notImplementedHandler('IDN-17'),
    // IDN-18 — Bila tentor menjadi blocked/archived: nonaktifkan user terkait, cabut refresh token, naikkan token_version.
    [EVENTS.TUTOR_STATUS_CHANGED]: notImplementedHandler('IDN-18'),
  };
}

module.exports = { buildHandlers };
