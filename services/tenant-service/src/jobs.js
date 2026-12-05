'use strict';

const { notImplementedJob } = require('@arkela/common');

/**
 * Job terjadwal Tenant & Subscription Service. Job dengan run notImplementedJob tidak dijalankan.
 * Ganti run dengan async (ctx) => {}; gunakan ctx.db.withSystem() untuk iterasi lintas tenant,
 * lalu ctx.db.withTenant(tenantId, ...) per tenant.
 */
function buildJobs(deps) { // eslint-disable-line no-unused-vars
  return [
    // TNT-15 — Coba ulang pembuatan akun Owner untuk tenant owner_pending=true.
    { name: 'retry-owner-account', everyMs: 300000, taskId: 'TNT-15', run: notImplementedJob('TNT-15') },
    // TNT-21 — Terbitkan invoice langganan H-7; pengingat H-7/H-3/H-0/H+3/H+6; past_due saat lewat jatuh tempo; suspended setelah tenggang 7 hari; trial berakhir tanpa bayar +14 hari -> terminated.
    { name: 'subscription-billing', everyMs: 3600000, taskId: 'TNT-21', run: notImplementedJob('TNT-21') },
  ];
}

module.exports = { buildJobs };
