'use strict';

const { createPlatformTenantsService } = require('./modules/platform-tenants/platform-tenants.service');
const { runSubscriptionBilling, runRetryOwnerAccount } = require('./modules/platform-tenants/subscription-billing');

/**
 * Job terjadwal Tenant & Subscription Service. Job dengan run notImplementedJob tidak dijalankan.
 * Gunakan ctx.db.withSystem() untuk iterasi lintas tenant.
 */
function buildJobs(deps) { // eslint-disable-line no-unused-vars
  return [
    // TNT-15 — Coba ulang pembuatan akun Owner untuk tenant owner_pending=true.
    {
      name: 'retry-owner-account',
      everyMs: 300000,
      taskId: 'TNT-15',
      run: (ctx) => runRetryOwnerAccount({ db: ctx.db, logger: ctx.logger, service: createPlatformTenantsService({ db: ctx.db, internal: ctx.internal, logger: ctx.logger }) }),
    },
    // TNT-21 — Terbitkan invoice H-7; past_due saat lewat jatuh tempo; suspended setelah tenggang 7 hari; trial lewat tanpa bayar -> terminated.
    { name: 'subscription-billing', everyMs: 3600000, taskId: 'TNT-21', run: (ctx) => runSubscriptionBilling({ db: ctx.db, logger: ctx.logger }) },
  ];
}

module.exports = { buildJobs };
