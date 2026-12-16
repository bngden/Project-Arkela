'use strict';

const { assertTransition } = require('@arkela/contracts');
const repo = require('./attendance-events.repository');

function requireTenantContext(event, client) {
  if (!event.tenant_id) throw new Error(`Event ${event.type} wajib memiliki tenant_id.`);
  if (!client) throw new Error(`Event ${event.type} wajib diproses dalam transaksi tenant.`);
}

async function cancelIfAllowed(event, { client, logger }, sessionId, taskId, { requireNotCheckedIn = false } = {}) {
  const session = await repo.findSessionRun(client, sessionId, { forUpdate: true });
  if (!session || session.status === 'cancelled') return { updated: false };
  if (requireNotCheckedIn && session.checked_in_at) {
    if (logger) logger.info({ session_id: sessionId, task_id: taskId }, 'pembatalan sesi diabaikan karena check-in sudah tercatat');
    return { updated: false, reason: 'already_checked_in' };
  }
  try {
    assertTransition('session', session.status, 'cancelled');
  } catch (error) {
    if (error.code !== 'INVALID_STATE_TRANSITION') throw error;
    if (logger) logger.warn({ session_id: sessionId, status: session.status, task_id: taskId }, 'status sesi tidak dapat dibatalkan menurut mesin status');
    return { updated: false, reason: 'invalid_transition' };
  }
  const updated = await repo.updateRunStatus(client, sessionId, session.status, 'cancelled');
  return { updated: Boolean(updated) };
}

async function handleSessionRescheduled(event, context = {}) {
  requireTenantContext(event, context.client);
  return cancelIfAllowed(event, context, event.data.old_session_id, 'ATT-11', { requireNotCheckedIn: true });
}

async function handleSessionCancelled(event, context = {}) {
  requireTenantContext(event, context.client);
  return cancelIfAllowed(event, context, event.data.session_id, 'ATT-12');
}

module.exports = { handleSessionRescheduled, handleSessionCancelled, cancelIfAllowed };
