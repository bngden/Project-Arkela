'use strict';

const { notImplementedJob } = require('@arkela/common');

/**
 * Job terjadwal Billing & Payment Service. Job dengan run notImplementedJob tidak dijalankan.
 * Ganti run dengan async (ctx) => {}; gunakan ctx.db.withSystem() untuk iterasi lintas tenant,
 * lalu ctx.db.withTenant(tenantId, ...) per tenant.
 */
function buildJobs(deps) { // eslint-disable-line no-unused-vars
  return [
    // BIL-22 — Pengingat jatuh tempo H-1, H-0, H+3; status overdue + invoice.overdue.
    { name: 'invoice-reminders-and-overdue', everyMs: 3600000, taskId: 'BIL-22', run: notImplementedJob('BIL-22') },
    // BIL-23 — Tanggal 1 (zona tenant): invoice bulanan skema monthly berdasarkan jumlah sesi terjadwal bulan itu.
    { name: 'monthly-invoices', everyMs: 3600000, taskId: 'BIL-23', run: notImplementedJob('BIL-23') },
    // BIL-24 — Cek status transaksi pending > 1 jam ke Midtrans (webhook hilang).
    { name: 'midtrans-reconciliation', everyMs: 86400000, taskId: 'BIL-24', run: notImplementedJob('BIL-24') },
  ];
}

module.exports = { buildJobs };
