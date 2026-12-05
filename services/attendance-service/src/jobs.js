'use strict';

const { notImplementedJob } = require('@arkela/common');

/**
 * Job terjadwal Attendance & Session Service. Job dengan run notImplementedJob tidak dijalankan.
 * Ganti run dengan async (ctx) => {}; gunakan ctx.db.withSystem() untuk iterasi lintas tenant,
 * lalu ctx.db.withTenant(tenantId, ...) per tenant.
 */
function buildJobs(deps) { // eslint-disable-line no-unused-vars
  return [
    // ATT-13 — Sesi tanpa check-in sampai selesai+2 jam -> no_show (perlu daftar sesi dari Scheduling /internal); ongoing tanpa check-out 2 jam setelah selesai -> AUTO_CHECKOUT.
    { name: 'detect-no-show-and-auto-checkout', everyMs: 600000, taskId: 'ATT-13', run: notImplementedJob('ATT-13') },
    // ATT-14 — Sesi done tanpa evaluasi melewati batas (default 24 jam) -> notifikasi N-12.
    { name: 'pending-evaluation-reminder', everyMs: 1800000, taskId: 'ATT-14', run: notImplementedJob('ATT-14') },
    // ATT-15 — Anomali belum diputuskan 72 jam -> peringatan merah dasbor Manajer.
    { name: 'unreviewed-anomaly-alert', everyMs: 3600000, taskId: 'ATT-15', run: notImplementedJob('ATT-15') },
  ];
}

module.exports = { buildJobs };
