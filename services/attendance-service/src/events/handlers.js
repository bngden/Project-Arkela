'use strict';

const { EVENTS } = require('@arkela/contracts');
const { notImplementedHandler } = require('@arkela/common');

/**
 * Handler event yang DILANGGANI Attendance & Session Service.
 * Daftar event berasal dari SUBSCRIPTIONS.attendance di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/07-attendance-service/03-events.md
 */
function buildHandlers(deps) { // eslint-disable-line no-unused-vars
  return {
    // ATT-11 — Bila session_run lama ada & belum check-in: tandai cancelled.
    [EVENTS.SESSION_RESCHEDULED]: notImplementedHandler('ATT-11'),
    // ATT-12 — Tandai session_run (bila ada) cancelled; tolak check-in berikutnya.
    [EVENTS.SESSION_CANCELLED]: notImplementedHandler('ATT-12'),
  };
}

module.exports = { buildHandlers };
