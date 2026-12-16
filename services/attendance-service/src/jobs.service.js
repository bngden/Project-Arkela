'use strict';

const { EVENTS, assertTransition } = require('@arkela/contracts');
const { enqueueEvent, uuidv7 } = require('@arkela/common');
const repo = require('./jobs.repository');

async function runTenantWork(ctx, tenantId, taskId, work) {
  try {
    return await ctx.db.withTenant(tenantId, work);
  } catch (error) {
    ctx.logger?.error({ err: error, tenant_id: tenantId, task_id: taskId }, 'job Attendance gagal untuk tenant');
    return null;
  }
}

async function detectNoShowAndAutoCheckout(ctx) {
  const now = new Date();
  const tenantIds = await ctx.db.withSystem((client) => repo.listTenantIdsForAutoCheckout(client, now));
  let autoCheckedOut = 0;
  for (const tenantId of tenantIds) {
    const count = await runTenantWork(ctx, tenantId, 'ATT-13', async (client) => {
      const sessions = await repo.lockDueAutoCheckouts(client, now);
      let changed = 0;
      for (const session of sessions) {
        assertTransition('session', 'ongoing', 'done');
        const checkedOutAt = now;
        const scheduledDuration = Math.max(0, Math.floor((new Date(session.ends_at) - new Date(session.starts_at)) / 60000));
        const actualDuration = Math.max(0, Math.min(scheduledDuration,
          Math.floor((new Date(session.ends_at) - new Date(session.checked_in_at || session.starts_at)) / 60000)));
        const attendance = await repo.insertAutoCheckoutAttendance(client, {
          id: uuidv7(), tenantId, sessionId: session.session_id, checkedOutAt,
        });
        if (!attendance) continue;
        const updated = await repo.markAutoCheckedOut(client, session.session_id, checkedOutAt, actualDuration);
        if (!updated) throw new Error(`Sesi ${session.session_id} berubah saat auto check-out; transaksi dibatalkan.`);
        await (ctx.enqueueEvent || enqueueEvent)(client, {
          producer: 'attendance', type: EVENTS.SESSION_CHECKED_OUT, tenantId,
          data: { session_id: session.session_id, checked_out_at: checkedOutAt.toISOString(), actual_duration_min: actualDuration },
        });
        changed += 1;
      }
      return changed;
    });
    autoCheckedOut += count || 0;
  }
  if (ctx.logger) ctx.logger.info({ auto_checked_out: autoCheckedOut, tenants_scanned: tenantIds.length }, 'job ATT-13 selesai; sesi tanpa check-in menunggu sumber jadwal Scheduling');
  return { tenants_scanned: tenantIds.length, auto_checked_out: autoCheckedOut, no_show_deferred: true };
}

async function pendingEvaluationReminder(ctx) {
  const now = new Date();
  const tenantIds = await ctx.db.withSystem((client) => repo.listTenantIdsWithPendingEvaluations(client, now));
  let candidates = 0;
  for (const tenantId of tenantIds) {
    const count = await runTenantWork(ctx, tenantId, 'ATT-14', async (client) => {
      if (!await repo.tryJobLock(client, tenantId, 'ATT-14')) return 0;
      const due = await repo.listPendingEvaluations(client, now);
      return due.length;
    });
    candidates += count || 0;
  }
  if (ctx.logger && candidates) ctx.logger.info({ candidates, tenants_scanned: tenantIds.length }, 'ATT-14 menemukan evaluasi tertunda; pengiriman pengingat menunggu fondasi Notification');
  return { tenants_scanned: tenantIds.length, candidates, notifications_sent: 0 };
}

async function unreviewedAnomalyAlert(ctx) {
  const now = new Date();
  const tenantIds = await ctx.db.withSystem((client) => repo.listTenantIdsWithUnreviewedAnomalies(client, now));
  let candidates = 0;
  for (const tenantId of tenantIds) {
    const count = await runTenantWork(ctx, tenantId, 'ATT-15', async (client) => {
      if (!await repo.tryJobLock(client, tenantId, 'ATT-15')) return 0;
      const due = await repo.listUnreviewedAnomalies(client, now);
      return due.length;
    });
    candidates += count || 0;
  }
  if (ctx.logger && candidates) ctx.logger.info({ candidates, tenants_scanned: tenantIds.length }, 'ATT-15 menemukan anomali lama; peringatan dasbor menunggu fondasi notifikasi');
  return { tenants_scanned: tenantIds.length, candidates, alerts_sent: 0 };
}

module.exports = { detectNoShowAndAutoCheckout, pendingEvaluationReminder, unreviewedAnomalyAlert };
