'use strict';

const { notImplementedJob } = require('@arkela/common');

/**
 * Job terjadwal Identity & Access Service. Job dengan run notImplementedJob tidak dijalankan.
 * Ganti run dengan async (ctx) => {}; gunakan ctx.db.withSystem() untuk iterasi lintas tenant,
 * lalu ctx.db.withTenant(tenantId, ...) per tenant.
 */
function buildJobs(deps) { // eslint-disable-line no-unused-vars
  return [
    // IDN-19 — Hapus otp_codes & magic_link_tokens kedaluwarsa > 7 hari, refresh_tokens kedaluwarsa > 30 hari.
    { name: 'purge-expired-tokens', everyMs: 3600000, taskId: 'IDN-19', run: notImplementedJob('IDN-19') },
  ];
}

module.exports = { buildJobs };
