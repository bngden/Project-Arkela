'use strict';

const { EVENTS } = require('@arkela/contracts');
const service = require('./events.service');

/**
 * Handler event yang DILANGGANI Scheduling Service.
 * Daftar event berasal dari SUBSCRIPTIONS.scheduling di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/06-scheduling-service/03-events.md
 */
function buildHandlers(deps) {
  const tenantHandler = (handler) => async (event, context = {}) => {
    if (!event.tenant_id) throw new Error(`Event ${event.type} wajib memiliki tenant_id.`);
    if (!context.client) throw new Error(`Event ${event.type} harus dijalankan oleh consumer dalam transaksi tenant.`);
    return handler(deps, event, context);
  };
  return {
    // SCH-22 — Upsert contract_snapshots. Bila tutor_id terisi & schedule_type fixed & status active: bangkitkan sesi sebanyak quota_total.
    [EVENTS.CONTRACT_CREATED]: tenantHandler(service.handleContractCreated),
    // SCH-23 — Perbarui snapshot. Ganti tentor permanen: ubah tutor_id sesi scheduled mulai effective_from.
    [EVENTS.CONTRACT_UPDATED]: tenantHandler(service.handleContractUpdated),
    // SCH-24 — Batalkan semua sesi scheduled/on_hold mendatang kontrak; tiket open -> cancelled.
    [EVENTS.CONTRACT_CANCELLED]: tenantHandler(service.handleContractCancelled),
    // SCH-25 — Tentor suspended/blocked: tandai lamaran submitted -> withdrawn; beri peringatan Admin atas sesi mendatang miliknya.
    [EVENTS.TUTOR_STATUS_CHANGED]: tenantHandler(service.handleTutorStatusChanged),
    // SCH-26 — Status sesi scheduled -> ongoing (catat riwayat).
    [EVENTS.SESSION_CHECKED_IN]: tenantHandler(service.handleSessionCheckedIn),
    // SCH-27 — Status sesi -> reported (dari ongoing/done/no_show/disputed).
    [EVENTS.SESSION_REPORTED]: tenantHandler(service.handleSessionReported),
    // SCH-28 — Status sesi -> no_show.
    [EVENTS.SESSION_NO_SHOW]: tenantHandler(service.handleSessionNoShow),
    // SCH-29 — Status sesi -> disputed.
    [EVENTS.ATTENDANCE_DISPUTED]: tenantHandler(service.handleAttendanceDisputed),
    // SCH-30 — approved -> reported; cancelled -> cancelled.
    [EVENTS.ATTENDANCE_RESOLVED]: tenantHandler(service.handleAttendanceResolved),
    // SCH-31 — Sesi scheduled berikutnya untuk kontrak/siswa tersebut -> on_hold (hard-lock).
    [EVENTS.QUOTA_EXHAUSTED]: tenantHandler(service.handleQuotaExhausted),
    // SCH-32 — Sesi on_hold kontrak tersebut -> scheduled; bangkitkan sesi tambahan sesuai kuota baru bila perlu.
    [EVENTS.INVOICE_PAID]: tenantHandler(service.handleInvoicePaid),
  };
}

module.exports = { buildHandlers };
