'use strict';

const { EVENTS, assertTransition } = require('@arkela/contracts');
const { AppError, enqueueEvent, uuidv7 } = require('@arkela/common');
const contracts = require('../modules/contracts/contracts.repository');

function requireTenant(event) {
  if (!event.tenant_id) throw new AppError('BAD_REQUEST', 'Event kontrak wajib memiliki tenant_id.');
}

async function appendStatusChange(deps, client, event, contract, nextStatus, reason) {
  assertTransition('contract', contract.status, nextStatus);
  await contracts.changeContractStatus(client, contract.id, nextStatus);
  await contracts.insertStatusHistory(client, {
    id: uuidv7(), tenantId: event.tenant_id, contractId: contract.id,
    fromStatus: contract.status, toStatus: nextStatus, reason,
  });
  await (deps.enqueueEvent || enqueueEvent)(client, {
    producer: 'contract', type: EVENTS.CONTRACT_STATUS_CHANGED,
    tenantId: event.tenant_id, requestId: event.request_id || null,
    data: { contract_id: contract.id, from: contract.status, to: nextStatus },
  });
}

async function handleJobOrderFilled(deps, event, { client }) {
  requireTenant(event);
  const { contract_id: contractId, tutor_id: tutorId } = event.data;
  const contract = await contracts.getContract(client, contractId, { forUpdate: true });
  if (!contract) throw new AppError('NOT_FOUND', 'Kontrak untuk job order tidak ditemukan.');
  if (!['open', 'tentative'].includes(contract.status)) return;

  if (contract.status === 'open' && contract.schedule_type === 'tentative') {
    if (contract.tutor_id !== tutorId) await contracts.assignContractTutor(client, contract.id, tutorId);
    await appendStatusChange(deps, client, event, contract, 'tentative', 'Tentor ditemukan dari job order.');
    return;
  }
  if (contract.tutor_id !== tutorId) await contracts.assignContractTutor(client, contract.id, tutorId);
}

async function handleScheduleConfirmed(deps, event, { client }) {
  requireTenant(event);
  const { contract_id: contractId, tutor_id: tutorId } = event.data;
  const contract = await contracts.getContract(client, contractId, { forUpdate: true });
  if (!contract) throw new AppError('NOT_FOUND', 'Kontrak untuk jadwal tidak ditemukan.');
  if (contract.status === 'active') return;
  if (!['open', 'tentative'].includes(contract.status)) return;

  assertTransition('contract', contract.status, 'active');
  if (tutorId && contract.tutor_id !== tutorId) await contracts.assignContractTutor(client, contract.id, tutorId);
  await appendStatusChange(deps, client, event, contract, 'active', 'Jadwal kontrak dikonfirmasi.');
}

async function handleInvoicePaid(deps, event, { client }) {
  requireTenant(event);
  const contractId = event.data.contract_id;
  if (!contractId || event.data.quota_added <= 0) return;
  const contract = await contracts.getContract(client, contractId, { forUpdate: true });
  if (!contract) throw new AppError('NOT_FOUND', 'Kontrak pada invoice tidak ditemukan.');
  if (contract.status !== 'paused') return;
  await appendStatusChange(deps, client, event, contract, 'active', 'Invoice perpanjangan telah dibayar.');
}

async function handleQuotaExhausted(deps, event, { client }) {
  requireTenant(event);
  if (!event.data.unpaid_invoice_id) return;
  const contract = await contracts.getContract(client, event.data.contract_id, { forUpdate: true });
  if (!contract) throw new AppError('NOT_FOUND', 'Kontrak dengan kuota habis tidak ditemukan.');
  if (contract.status !== 'active') return;
  await appendStatusChange(deps, client, event, contract, 'paused', 'Kuota habis dan invoice perpanjangan belum lunas (hard-lock).');
}

module.exports = { handleJobOrderFilled, handleScheduleConfirmed, handleInvoicePaid, handleQuotaExhausted };
