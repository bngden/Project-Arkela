'use strict';

const { errors } = require('@arkela/common');
const repo = require('./internal.repository');

function requireTenant(tenantId) {
  if (!tenantId) throw errors.badRequest('Konteks tenant tidak ditemukan.');
}

async function getContract(deps, { tenantId, id }) {
  requireTenant(tenantId);
  return deps.db.withTenant(tenantId, async (client) => {
    const contract = await repo.findContract(client, id);
    if (!contract) throw errors.notFound('Kontrak');
    const [studentIds, subjectIds, statusHistory, trialEvaluation] = await Promise.all([
      repo.getContractStudents(client, id), repo.getContractSubjects(client, id),
      repo.getStatusHistory(client, id), repo.getTrialEvaluation(client, id),
    ]);
    return {
      ...contract,
      student_ids: studentIds,
      subject_ids: subjectIds,
      status_history: statusHistory,
      trial_evaluation: trialEvaluation,
    };
  });
}

async function getLeadStats(deps, { tenantId, filters }) {
  requireTenant(tenantId);
  return deps.db.withTenant(tenantId, async (client) => {
    const items = await repo.getLeadStats(client, filters);
    const totals = items.reduce((result, item) => ({
      leads: result.leads + item.lead_count,
      trials: result.trials + item.trial_count,
      converted: result.converted + item.converted_count,
    }), { leads: 0, trials: 0, converted: 0 });
    return {
      period: { start_date: filters.start_date, end_date: filters.end_date },
      branch_id: filters.branch_id || null,
      totals,
      items,
    };
  });
}

module.exports = { getContract, getLeadStats };
