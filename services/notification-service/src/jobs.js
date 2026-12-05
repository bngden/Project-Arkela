'use strict';

const { notImplementedJob } = require('@arkela/common');

/**
 * Job terjadwal Notification & Reporting Service. Job dengan run notImplementedJob tidak dijalankan.
 * Ganti run dengan async (ctx) => {}; gunakan ctx.db.withSystem() untuk iterasi lintas tenant,
 * lalu ctx.db.withTenant(tenantId, ...) per tenant.
 */
function buildJobs(deps) { // eslint-disable-line no-unused-vars
  return [
    // NTF-29 — Kirim outbound_messages queued ke BSP/email (retry 3x, backoff), perbarui status.
    { name: 'dispatch-outbound-messages', everyMs: 5000, taskId: 'NTF-29', run: notImplementedJob('NTF-29') },
    // NTF-30 — N-05 pengingat H-1 (jam pengingat harian) - ambil sesi besok dari Scheduling /internal.
    { name: 'daily-reminders', everyMs: 3600000, taskId: 'NTF-30', run: notImplementedJob('NTF-30') },
    // NTF-31 — Tanggal 1 pukul 06.00 waktu tenant: laporan bulanan + ringkasan WA ke Owner.
    { name: 'monthly-owner-report', everyMs: 3600000, taskId: 'NTF-31', run: notImplementedJob('NTF-31') },
  ];
}

module.exports = { buildJobs };
