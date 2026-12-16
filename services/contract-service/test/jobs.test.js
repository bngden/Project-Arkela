'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildJobs } = require('../src/jobs');
const { EVENTS } = require('@arkela/contracts');
const { runLeadFollowupReminder, runCompleteIdleContracts } = require('../src/jobs.service');

const tenantOne = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const tenantTwo = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const leadId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const contractId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const pausedContractId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

test('CRM-18 dan CRM-19 terdaftar dengan interval yang ditentukan', () => {
  const jobs = buildJobs();
  assert.deepEqual(jobs.map(({ name, everyMs }) => [name, everyMs]), [
    ['lead-follow-up-reminder', 60 * 60 * 1000],
    ['complete-idle-contracts', 24 * 60 * 60 * 1000],
  ]);
  assert.equal(jobs.every((job) => !job.run.notImplemented), true);
});

test('CRM-18 mencatat reminder hanya sekali per status lead dan mengisolasi tiap tenant', async () => {
  const recorded = new Set();
  const tenantCalls = [];
  const inserted = [];
  const thresholdParams = [];
  function clientFor(tenantId) {
    return {
      async query(sql, params = []) {
        const query = sql.replace(/\s+/g, ' ').trim();
        if (query.startsWith('SELECT l.id, l.tenant_id')) {
          thresholdParams.push(params[0]);
          return { rows: tenantId === tenantOne && !recorded.has(leadId)
            ? [{ id: leadId, tenant_id: tenantOne, parent_name: 'Nadia', status: 'contacted' }]
            : [] };
        }
        if (query.startsWith('INSERT INTO lead_activities')) {
          inserted.push({ tenantId, params });
          recorded.add(params[2]);
          return { rows: [] };
        }
        return { rows: [] };
      },
    };
  }
  const ctx = {
    db: {
      withSystem: (fn) => fn({ query: async () => ({ rows: [{ tenant_id: tenantOne }, { tenant_id: tenantTwo }] }) }),
      withTenant: (tenantId, fn) => {
        tenantCalls.push(tenantId);
        return fn(clientFor(tenantId));
      },
    },
    logger: { warn() {} },
  };
  const now = new Date('2026-12-16T00:00:00Z');

  assert.deepEqual(await runLeadFollowupReminder(ctx, now), { tenant_count: 2, reminders_recorded: 1 });
  assert.deepEqual(await runLeadFollowupReminder(ctx, now), { tenant_count: 2, reminders_recorded: 0 });
  assert.deepEqual(tenantCalls, [tenantOne, tenantTwo, tenantOne, tenantTwo]);
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].tenantId, tenantOne);
  assert.match(inserted[0].params[3], /^\[CRM-18\] Pengingat follow up/);
  assert.equal(thresholdParams[0].toISOString(), '2026-12-13T00:00:00.000Z');
});

test('CRM-19 menyelesaikan kontrak aktif yang kedaluwarsa dan mencatat history serta event', async () => {
  const contracts = new Map([
    [contractId, { id: contractId, tenant_id: tenantOne, status: 'active', end_date: '2026-12-01' }],
    [pausedContractId, { id: pausedContractId, tenant_id: tenantOne, status: 'paused', end_date: null }],
  ]);
  const histories = [];
  const events = [];
  const warnings = [];
  const tenantCalls = [];
  const client = {
    async query(sql, params = []) {
      const query = sql.replace(/\s+/g, ' ').trim();
      if (query.startsWith('SELECT c.*')) {
        return { rows: [...contracts.values()].filter((contract) => contract.status !== 'completed').map((contract) => ({ ...contract })) };
      }
      if (query.startsWith('UPDATE contracts SET status =')) {
        const contract = contracts.get(params[0]);
        contract.status = 'completed';
        return { rows: [contract] };
      }
      if (query.startsWith('INSERT INTO contract_status_histories')) {
        histories.push(params);
        return { rows: [] };
      }
      return { rows: [] };
    },
  };
  const ctx = {
    db: {
      withSystem: (fn) => fn({ query: async () => ({ rows: [{ tenant_id: tenantOne }] }) }),
      withTenant: (tenantId, fn) => {
        tenantCalls.push(tenantId);
        return fn(client);
      },
    },
    enqueueEvent: async (_client, event) => events.push(event),
    logger: { warn: (meta) => warnings.push(meta) },
  };

  const result = await runCompleteIdleContracts(ctx, new Date('2026-12-16T00:00:00Z'));
  assert.deepEqual(result, { tenant_count: 1, completed: 1, skipped_transitions: 1 });
  assert.deepEqual(tenantCalls, [tenantOne]);
  assert.equal(contracts.get(contractId).status, 'completed');
  assert.equal(contracts.get(pausedContractId).status, 'paused');
  assert.equal(histories.length, 1);
  assert.equal(histories[0][3], 'active');
  assert.equal(histories[0][4], 'completed');
  assert.equal(events.length, 1);
  assert.equal(events[0].type, EVENTS.CONTRACT_STATUS_CHANGED);
  assert.equal(warnings.length, 1);
});
