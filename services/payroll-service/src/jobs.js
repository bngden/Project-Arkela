'use strict';

const { scheduled } = require('./modules/periods/periods.service');

/**
 * Job terjadwal Payroll Service. Job dengan run notImplementedJob tidak dijalankan.
 * Ganti run dengan async (ctx) => {}; gunakan ctx.db.withSystem() untuk iterasi lintas tenant,
 * lalu ctx.db.withTenant(tenantId, ...) per tenant.
 */
function buildJobs() {
  return [
    { name: 'payroll-pdf', everyMs: 5000, taskId: 'PAY-17', run: require('./documents/payroll').run },
    // PAY-16 — Pada tanggal tutup buku tenant: bentuk periode & payroll draf dari item pending; item sesi tanpa evaluasi tidak ada (dibawa otomatis ke periode berikutnya).
    { name: 'close-payroll-period', everyMs: 3600000, taskId: 'PAY-16', run: scheduled },
  ];
}

module.exports = { buildJobs };
