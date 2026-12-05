'use strict';

const { notImplementedJob } = require('@arkela/common');

/**
 * Job terjadwal Scheduling Service. Job dengan run notImplementedJob tidak dijalankan.
 * Ganti run dengan async (ctx) => {}; gunakan ctx.db.withSystem() untuk iterasi lintas tenant,
 * lalu ctx.db.withTenant(tenantId, ...) per tenant.
 */
function buildJobs(deps) { // eslint-disable-line no-unused-vars
  return [
    // SCH-33 — Tiket open melewati apply_deadline -> expired.
    { name: 'expire-job-orders', everyMs: 900000, taskId: 'SCH-33', run: notImplementedJob('SCH-33') },
    // SCH-34 — Kontrak skema bulanan: bangkitkan sesi 4 minggu ke depan secara bergulir.
    { name: 'roll-monthly-sessions', everyMs: 86400000, taskId: 'SCH-34', run: notImplementedJob('SCH-34') },
  ];
}

module.exports = { buildJobs };
