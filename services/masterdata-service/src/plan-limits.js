'use strict';

const { AppError } = require('@arkela/common');

/** Batas paket diambil dari Tenant & Subscription (TNT-20) lewat klien internal; null = tidak terbatas. */
async function fetchPlanLimits(internal, { tenantId, requestId }) {
  const res = await internal.get('tenant', '/internal/plan-limits', { tenantId, requestId });
  return res.limits;
}

/**
 * Pemakaian dihitung dari database sendiri (tentor/siswa aktif ada di sini), lalu dibandingkan dengan batas.
 * `adding` = jumlah entitas yang akan ditambah. Panggil di dalam transaksi setelah advisory lock per tenant
 * agar dua permintaan paralel tidak sama-sama lolos.
 */
function assertWithinLimit({ limit, used, adding = 1, name }) {
  if (limit === null || limit === undefined) return;
  if (used + adding > limit) {
    throw new AppError('PLAN_LIMIT_REACHED', `Batas ${name} pada paket Anda tercapai.`, { limit_key: name, max: limit, used });
  }
}

async function lockTenantScope(client, scope, tenantId) {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${scope}:${tenantId}`]);
}

module.exports = { fetchPlanLimits, assertWithinLimit, lockTenantScope };
