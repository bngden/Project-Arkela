'use strict';

const { EVENTS, assertTransition } = require('@arkela/contracts');
const { enqueueEvent, uuidv7 } = require('@arkela/common');
const repo = require('./jobs.repository');
const contracts = require('./modules/contracts/contracts.repository');

const FOLLOWUP_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const IDLE_QUOTA_AGE_MS = 14 * 24 * 60 * 60 * 1000;

async function runLeadFollowupReminder(ctx, now = new Date()) {
  const tenantIds = await ctx.db.withSystem((client) => repo.listLeadTenantIds(client));
  const threshold = new Date(now.getTime() - FOLLOWUP_AGE_MS);
  let remindersRecorded = 0;

  for (const tenantId of tenantIds) {
    const count = await ctx.db.withTenant(tenantId, async (client) => {
      const candidates = await repo.listFollowupCandidates(client, threshold);
      for (const lead of candidates) {
        await repo.recordFollowupReminder(client, {
          id: uuidv7(), leadId: lead.id, tenantId,
          note: `[CRM-18] Pengingat follow up untuk prospek ${lead.parent_name} (status: ${lead.status}).`,
        });
        if (ctx.logger) {
          ctx.logger.warn({ tenant_id: tenantId, lead_id: lead.id, task_id: 'CRM-18' },
            'pengingat prospek dicatat; event notifikasi in-app belum tersedia di katalog kontrak');
        }
      }
      return candidates.length;
    });
    remindersRecorded += count;
  }
  return { tenant_count: tenantIds.length, reminders_recorded: remindersRecorded };
}

async function runCompleteIdleContracts(ctx, now = new Date()) {
  const tenantIds = await ctx.db.withSystem((client) => repo.listContractTenantIds(client));
  const today = now.toISOString().slice(0, 10);
  const quotaCutoff = new Date(now.getTime() - IDLE_QUOTA_AGE_MS);
  let completed = 0;
  let skippedTransitions = 0;

  for (const tenantId of tenantIds) {
    const result = await ctx.db.withTenant(tenantId, async (client) => {
      const candidates = await repo.listCompletionCandidates(client, today, quotaCutoff);
      let tenantCompleted = 0;
      let tenantSkipped = 0;
      for (const contract of candidates) {
        try {
          assertTransition('contract', contract.status, 'completed');
        } catch (error) {
          if (error.code === 'INVALID_STATE_TRANSITION') {
            tenantSkipped += 1;
            if (ctx.logger) ctx.logger.warn({ tenant_id: tenantId, contract_id: contract.id, from: contract.status, task_id: 'CRM-19' },
              'kontrak tidak diselesaikan karena transisi status dilarang mesin status');
            continue;
          }
          throw error;
        }

        await repo.markContractCompleted(client, contract.id);
        await contracts.insertStatusHistory(client, {
          id: uuidv7(), tenantId, contractId: contract.id,
          fromStatus: contract.status, toStatus: 'completed',
          reason: contract.status === 'active'
            ? 'Tanggal akhir kontrak telah lewat.'
            : 'Kontrak melewati masa idle kuota 14 hari.',
        });
        await (ctx.enqueueEvent || enqueueEvent)(client, {
          producer: 'contract', type: EVENTS.CONTRACT_STATUS_CHANGED,
          tenantId, requestId: null,
          data: { contract_id: contract.id, from: contract.status, to: 'completed' },
        });
        tenantCompleted += 1;
      }
      return { completed: tenantCompleted, skipped: tenantSkipped };
    });
    completed += result.completed;
    skippedTransitions += result.skipped;
  }
  return { tenant_count: tenantIds.length, completed, skipped_transitions: skippedTransitions };
}

module.exports = { runLeadFollowupReminder, runCompleteIdleContracts, FOLLOWUP_AGE_MS, IDLE_QUOTA_AGE_MS };
