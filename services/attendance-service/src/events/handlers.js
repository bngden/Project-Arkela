'use strict';

const { EVENTS } = require('@arkela/contracts');
const service = require('./attendance-events.service');

/**
 * Handler event yang DILANGGANI Attendance & Session Service.
 * Daftar event berasal dari SUBSCRIPTIONS.attendance di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/07-attendance-service/03-events.md
 */
function buildHandlers(_deps) {
  return {
    // ATT-11 — Bila session_run lama ada & belum check-in: tandai cancelled.
    [EVENTS.SESSION_RESCHEDULED]: service.handleSessionRescheduled,
    // ATT-12 — Tandai session_run (bila ada) cancelled; tolak check-in berikutnya.
    [EVENTS.SESSION_CANCELLED]: service.handleSessionCancelled,
  };
}

module.exports = { buildHandlers };
