'use strict';

const service = require('./jobs.service');

/**
 * Job terjadwal Scheduling Service. Gunakan ctx.db.withSystem() untuk mencari tenant,
 * lalu ctx.db.withTenant(tenantId, ...) untuk perubahan data per tenant.
 */
function buildJobs(_deps) {
  return [
    // SCH-33 — Tiket open melewati apply_deadline -> expired.
    { name: 'expire-job-orders', everyMs: 900000, taskId: 'SCH-33', run: service.expireJobOrders },
    // SCH-34 — Kontrak skema bulanan: bangkitkan sesi 4 minggu ke depan secara bergulir.
    { name: 'roll-monthly-sessions', everyMs: 86400000, taskId: 'SCH-34', run: service.rollMonthlySessions },
  ];
}

module.exports = { buildJobs };
