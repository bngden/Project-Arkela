'use strict';

const service = require('./jobs.service');

/**
 * Job terjadwal CRM & Contract Service. Job dengan run notImplementedJob tidak dijalankan.
 * Ganti run dengan async (ctx) => {}; gunakan ctx.db.withSystem() untuk iterasi lintas tenant,
 * lalu ctx.db.withTenant(tenantId, ...) per tenant.
 */
function buildJobs() {
  return [
    // CRM-18 — Prospek tanpa perubahan status 3 hari -> pengingat follow up (notifikasi in-app Admin).
    { name: 'lead-follow-up-reminder', everyMs: 3600000, taskId: 'CRM-18', run: (ctx) => service.runLeadFollowupReminder(ctx) },
    // CRM-19 — Kontrak dengan kuota habis & tidak diperpanjang 14 hari, atau end_date lewat -> completed.
    { name: 'complete-idle-contracts', everyMs: 86400000, taskId: 'CRM-19', run: (ctx) => service.runCompleteIdleContracts(ctx) },
  ];
}

module.exports = { buildJobs };
