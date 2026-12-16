'use strict';


/**
 * Logika bisnis modul "internal" — Attendance & Session Service.
 * Aturan bisnis & transaksi: gunakan deps.db.withTenant(tenantId, async (client) => ...),
 * panggil repository dengan `client` yang sama, dan enqueueEvent(client, {...}) untuk event.
 * Validasi transisi status dengan assertTransition() dari @arkela/contracts.
 */
const { errors } = require('@arkela/common');
const repo = require('./internal.repository');

async function getAttendanceStats(deps, { tenantId, filters }) {
  if (!tenantId) throw errors.badRequest('Konteks tenant tidak ditemukan.');
  const items = await deps.db.withTenant(tenantId, (client) => repo.getAttendanceStats(client, filters));
  const totals = items.reduce((result, item) => {
    for (const key of ['total_sessions', 'checked_in_sessions', 'checked_out_sessions', 'reported_sessions', 'anomalous_sessions']) {
      result[key] += Number(item[key] || 0);
    }
    return result;
  }, { total_sessions: 0, checked_in_sessions: 0, checked_out_sessions: 0, reported_sessions: 0, anomalous_sessions: 0 });
  return { period: { from: filters.from || null, to: filters.to || null }, items, totals };
}

module.exports = { getAttendanceStats };
