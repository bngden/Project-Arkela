'use strict';

const { EVENTS } = require('@arkela/contracts');
const { notImplementedHandler } = require('@arkela/common');

/**
 * Handler event yang DILANGGANI Notification & Reporting Service.
 * Daftar event berasal dari SUBSCRIPTIONS.notification di @arkela/contracts (jangan menambah event di sini tanpa mengubah kontrak).
 * Signature handler: async (event, { client, logger }) => {}
 *   - `client` sudah berada dalam transaksi dengan konteks tenant event (RLS aktif).
 *   - Idempotensi sudah dijamin (tabel processed_events); jangan cek ulang event_id.
 * Spesifikasi: task/10-notification-service/03-events.md
 */
function buildHandlers(deps) { // eslint-disable-line no-unused-vars
  return {
    // NTF-14 — N-01 OTP via template authentication ke nomor tentor (prioritas tinggi, tetap terkirim walau kuota habis).
    [EVENTS.AUTH_OTP_REQUESTED]: notImplementedHandler('NTF-14'),
    // NTF-15 — Kirim magic link via WhatsApp.
    [EVENTS.AUTH_MAGIC_LINK_ISSUED]: notImplementedHandler('NTF-15'),
    // NTF-16 — Undangan aktivasi Owner via email + WhatsApp. tenant_id event = tenant baru.
    [EVENTS.TENANT_CREATED]: notImplementedHandler('NTF-16'),
    // NTF-17 — N-09 push/in-app ke eligible_tutor_ids.
    [EVENTS.JOB_ORDER_OPENED]: notImplementedHandler('NTF-17'),
    // NTF-18 — N-10 ke tentor terpilih & pelamar lain.
    [EVENTS.JOB_ORDER_FILLED]: notImplementedHandler('NTF-18'),
    // NTF-19 — Jadwal baru ke tentor & orang tua.
    [EVENTS.SCHEDULE_CONFIRMED]: notImplementedHandler('NTF-19'),
    // NTF-20 — N-11 perubahan jadwal ke orang tua & tentor.
    [EVENTS.SESSION_RESCHEDULED]: notImplementedHandler('NTF-20'),
    // NTF-21 — Pemberitahuan pembatalan ke pihak terkait.
    [EVENTS.SESSION_CANCELLED]: notImplementedHandler('NTF-21'),
    // NTF-22 — N-02 Tentor Tiba ke orang tua (hanya mode home_visit).
    [EVENTS.SESSION_CHECKED_IN]: notImplementedHandler('NTF-22'),
    // NTF-23 — N-03 laporan sesi per siswa ke orang tua (< 2 menit, NFR-04); N-04 bila attendance=absent.
    [EVENTS.SESSION_REPORTED]: notImplementedHandler('NTF-23'),
    // NTF-24 — N-06 invoice + tautan bayar ke orang tua.
    [EVENTS.INVOICE_ISSUED]: notImplementedHandler('NTF-24'),
    // NTF-25 — N-07 pengingat jatuh tempo.
    [EVENTS.INVOICE_OVERDUE]: notImplementedHandler('NTF-25'),
    // NTF-26 — N-08 kuitansi digital.
    [EVENTS.INVOICE_PAID]: notImplementedHandler('NTF-26'),
    // NTF-27 — N-06 notifikasi in-app Admin (kuota kritis).
    [EVENTS.QUOTA_CRITICAL]: notImplementedHandler('NTF-27'),
    // NTF-28 — N-13 slip gaji terbit ke setiap tentor (push + WA).
    [EVENTS.PAYROLL_APPROVED]: notImplementedHandler('NTF-28'),
  };
}

module.exports = { buildHandlers };
