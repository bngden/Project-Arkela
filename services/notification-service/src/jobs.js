'use strict';

/**
 * Job terjadwal Notification & Reporting Service. Job dengan run notImplementedJob tidak dijalankan.
 * Ganti run dengan async (ctx) => {}; gunakan ctx.db.withSystem() untuk iterasi lintas tenant,
 * lalu ctx.db.withTenant(tenantId, ...) per tenant.
 */
function buildJobs() {
  return [
    // NTF-29 — Kirim outbound_messages queued ke BSP/email (retry 3x, backoff), perbarui status.
    { name: 'dispatch-outbound-messages', everyMs: 5000, taskId: 'NTF-29', run: require('./dispatch').dispatch },
    // NTF-30 — N-05 pengingat H-1 (jam pengingat harian) - ambil sesi besok dari Scheduling /internal.
    { name: 'daily-reminders', everyMs: 3600000, taskId: 'NTF-30', run: require('./jobs/daily-reminders') },
    // NTF-31 — Tanggal 1 pukul 06.00 waktu tenant: laporan bulanan + ringkasan WA ke Owner.
    { name: 'monthly-owner-report', everyMs: 3600000, taskId: 'NTF-31', run: require('./jobs/monthly-owner-report') },
    { name: 'process-report-exports', everyMs: 5000, taskId: 'NTF-06', run: require('./report-exports') },
  ];
}

module.exports = { buildJobs };
