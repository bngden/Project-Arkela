'use strict';

const { EVENTS } = require('@arkela/contracts');
const { notImplementedHandler } = require('@arkela/common');

/**
 * Handler event yang DILANGGANI Scheduling Service.
 * Daftar event berasal dari SUBSCRIPTIONS.scheduling di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/06-scheduling-service/03-events.md
 */
function buildHandlers(deps) { // eslint-disable-line no-unused-vars
  return {
    // SCH-22 — Upsert contract_snapshots. Bila tutor_id terisi & schedule_type fixed & status active: bangkitkan sesi sebanyak quota_total.
    [EVENTS.CONTRACT_CREATED]: notImplementedHandler('SCH-22'),
    // SCH-23 — Perbarui snapshot. Ganti tentor permanen: ubah tutor_id sesi scheduled mulai effective_from.
    [EVENTS.CONTRACT_UPDATED]: notImplementedHandler('SCH-23'),
    // SCH-24 — Batalkan semua sesi scheduled/on_hold mendatang kontrak; tiket open -> cancelled.
    [EVENTS.CONTRACT_CANCELLED]: notImplementedHandler('SCH-24'),
    // SCH-25 — Tentor suspended/blocked: tandai lamaran submitted -> withdrawn; beri peringatan Admin atas sesi mendatang miliknya.
    [EVENTS.TUTOR_STATUS_CHANGED]: notImplementedHandler('SCH-25'),
    // SCH-26 — Status sesi scheduled -> ongoing (catat riwayat).
    [EVENTS.SESSION_CHECKED_IN]: notImplementedHandler('SCH-26'),
    // SCH-27 — Status sesi -> reported (dari ongoing/done/no_show/disputed).
    [EVENTS.SESSION_REPORTED]: notImplementedHandler('SCH-27'),
    // SCH-28 — Status sesi -> no_show.
    [EVENTS.SESSION_NO_SHOW]: notImplementedHandler('SCH-28'),
    // SCH-29 — Status sesi -> disputed.
    [EVENTS.ATTENDANCE_DISPUTED]: notImplementedHandler('SCH-29'),
    // SCH-30 — approved -> reported; cancelled -> cancelled.
    [EVENTS.ATTENDANCE_RESOLVED]: notImplementedHandler('SCH-30'),
    // SCH-31 — Sesi scheduled berikutnya untuk kontrak/siswa tersebut -> on_hold (hard-lock).
    [EVENTS.QUOTA_EXHAUSTED]: notImplementedHandler('SCH-31'),
    // SCH-32 — Sesi on_hold kontrak tersebut -> scheduled; bangkitkan sesi tambahan sesuai kuota baru bila perlu.
    [EVENTS.INVOICE_PAID]: notImplementedHandler('SCH-32'),
  };
}

module.exports = { buildHandlers };
