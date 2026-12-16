'use strict';

const { EVENTS } = require('@arkela/contracts');

/**
 * Handler event yang DILANGGANI Notification & Reporting Service.
 * Daftar event berasal dari SUBSCRIPTIONS.notification di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/10-notification-service/03-events.md
 */
function buildHandlers(deps) {
  const family = require('./family').familyHandler(deps);
  const system = require('./system')(deps);
  return {
    // NTF-14 — N-01 OTP via template authentication ke nomor tentor (prioritas tinggi, tetap terkirim walau kuota habis).
    [EVENTS.AUTH_OTP_REQUESTED]: system[EVENTS.AUTH_OTP_REQUESTED],
    // NTF-15 — Kirim magic link via WhatsApp.
    [EVENTS.AUTH_MAGIC_LINK_ISSUED]: system[EVENTS.AUTH_MAGIC_LINK_ISSUED],
    // NTF-16 — Undangan aktivasi Owner via email + WhatsApp. tenant_id event = tenant baru.
    [EVENTS.TENANT_CREATED]: system[EVENTS.TENANT_CREATED],
    // NTF-17 — N-09 push/in-app ke eligible_tutor_ids.
    [EVENTS.JOB_ORDER_OPENED]: system[EVENTS.JOB_ORDER_OPENED],
    // NTF-18 — N-10 ke tentor terpilih & pelamar lain.
    [EVENTS.JOB_ORDER_FILLED]: system[EVENTS.JOB_ORDER_FILLED],
    // NTF-19 — Jadwal baru ke tentor & orang tua.
    [EVENTS.SCHEDULE_CONFIRMED]: system[EVENTS.SCHEDULE_CONFIRMED],
    // NTF-20 — N-11 perubahan jadwal ke orang tua & tentor.
    [EVENTS.SESSION_RESCHEDULED]: system[EVENTS.SESSION_RESCHEDULED],
    // NTF-21 — Pemberitahuan pembatalan ke pihak terkait.
    [EVENTS.SESSION_CANCELLED]: system[EVENTS.SESSION_CANCELLED],
    // NTF-22 — N-02 Tentor Tiba ke orang tua (hanya mode home_visit).
    [EVENTS.SESSION_CHECKED_IN]: family,
    // NTF-23 — N-03 laporan sesi per siswa ke orang tua (< 2 menit, NFR-04); N-04 bila attendance=absent.
    [EVENTS.SESSION_REPORTED]: family,
    // NTF-24 — N-06 invoice + tautan bayar ke orang tua.
    [EVENTS.INVOICE_ISSUED]: family,
    // NTF-25 — N-07 pengingat jatuh tempo.
    [EVENTS.INVOICE_OVERDUE]: family,
    // NTF-26 — N-08 kuitansi digital.
    [EVENTS.INVOICE_PAID]: family,
    // NTF-27 — N-06 notifikasi in-app Admin (kuota kritis).
    [EVENTS.QUOTA_CRITICAL]: system[EVENTS.QUOTA_CRITICAL],
    // NTF-28 — N-13 slip gaji terbit ke setiap tentor (push + WA).
    [EVENTS.PAYROLL_APPROVED]: require('./payroll').approved(deps),
  };
}

module.exports = { buildHandlers };
