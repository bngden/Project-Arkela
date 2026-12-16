'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { uuidv7 } = require('@arkela/common');
const { EVENTS } = require('@arkela/contracts');
const repo = require('../src/jobs.repository');
const { buildJobs } = require('../src/jobs');
const schedulesRepo = require('../src/modules/schedules/schedules.repository');
const conflictsRepo = require('../src/modules/internal/internal.repository');

const tenantA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const tenantB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function mockRepository(overrides) {
  const original = {};
  for (const [name, implementation] of Object.entries(overrides)) {
    original[name] = repo[name];
    repo[name] = implementation;
  }
  return () => { for (const [name, implementation] of Object.entries(original)) repo[name] = implementation; };
}

function context() {
  const tenantTransactions = [];
  const systemTransactions = [];
  const logs = { info: [], warn: [], error: [] };
  const db = {
    async withSystem(callback) {
      const client = { scope: 'system' };
      systemTransactions.push(client);
      return callback(client);
    },
    async withTenant(tenantId, callback) {
      const client = { scope: tenantId };
      tenantTransactions.push({ tenantId, client });
      return callback(client);
    },
  };
  const logger = Object.fromEntries(Object.keys(logs).map((level) => [level, (...args) => logs[level].push(args)]));
  return { ctx: { db, logger }, tenantTransactions, systemTransactions, logs };
}

test('SCH-33/SCH-34 jobs are registered with their specified cadence and are runnable', () => {
  const jobs = buildJobs({});
  assert.deepEqual(jobs.map(({ name, everyMs, taskId }) => ({ name, everyMs, taskId })), [
    { name: 'expire-job-orders', everyMs: 15 * 60 * 1000, taskId: 'SCH-33' },
    { name: 'roll-monthly-sessions', everyMs: 24 * 60 * 60 * 1000, taskId: 'SCH-34' },
  ]);
  assert.ok(jobs.every((job) => typeof job.run === 'function' && !job.run.notImplemented));
});

test('SCH-33 expires only overdue open orders in each tenant and repeated runs do not repeat transitions', async () => {
  const orders = [
    { id: 'order-a-expired', tenant_id: tenantA, status: 'open', expired: true },
    { id: 'order-a-future', tenant_id: tenantA, status: 'open', expired: false },
    { id: 'order-b-expired', tenant_id: tenantB, status: 'open', expired: true },
    { id: 'order-already-expired', tenant_id: tenantB, status: 'expired', expired: true },
  ];
  const calls = { scans: [], updates: [] };
  const restore = mockRepository({
    listTenantsWithExpiredOrders: async (client) => {
      assert.equal(client.scope, 'system');
      calls.scans.push(client);
      return [...new Set(orders.filter((order) => order.status === 'open' && order.expired).map((order) => order.tenant_id))];
    },
    listExpiredOpenOrders: async (client) => orders.filter((order) => order.tenant_id === client.scope && order.status === 'open' && order.expired),
    expireJobOrder: async (client, id) => {
      const order = orders.find((item) => item.id === id && item.tenant_id === client.scope && item.status === 'open' && item.expired);
      if (!order) return null;
      order.status = 'expired';
      calls.updates.push(id);
      return order;
    },
  });
  const f = context();
  try {
    const run = buildJobs({}).find((job) => job.taskId === 'SCH-33').run;
    const first = await run(f.ctx);
    const second = await run(f.ctx);
    assert.deepEqual(first, { tenants_scanned: 2, expired_count: 2 });
    assert.deepEqual(second, { tenants_scanned: 0, expired_count: 0 });
    assert.deepEqual(calls.updates.sort(), ['order-a-expired', 'order-b-expired']);
    assert.ok(f.tenantTransactions.some((item) => item.tenantId === tenantA));
    assert.ok(f.tenantTransactions.some((item) => item.tenantId === tenantB));
    assert.equal(orders.find((item) => item.id === 'order-a-future').status, 'open');
  } finally { restore(); }
});

test('SCH-33 continues processing other tenants if one tenant transaction fails', async () => {
  const restore = mockRepository({
    listTenantsWithExpiredOrders: async () => [tenantA, tenantB],
    listExpiredOpenOrders: async (client) => {
      if (client.scope === tenantA) throw new Error('tenant database error');
      return [];
    },
  });
  const f = context();
  try {
    const result = await buildJobs({}).find((job) => job.taskId === 'SCH-33').run(f.ctx);
    assert.deepEqual(result, { tenants_scanned: 2, expired_count: 0 });
    assert.deepEqual(f.tenantTransactions.map((item) => item.tenantId), [tenantA, tenantB]);
    assert.equal(f.logs.error.length, 1);
  } finally { restore(); }
});

test('SCH-34 rolls only verified monthly contracts to a four-week horizon and avoids duplicate sessions', async () => {
  const contractId = uuidv7();
  const packageId = uuidv7();
  const dateParts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date()).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  const localDate = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
  const weekday = new Date(`${localDate}T00:00:00.000Z`).getUTCDay();
  const patterns = Array.from({ length: 7 }, (_, day) => ({
    id: uuidv7(), weekday: (weekday + day) % 7, start_time: '10:00', end_time: '11:00', valid_from: localDate,
  }));
  const inserted = [];
  const emitted = [];
  const activeFunctions = {};
  const replace = (object, name, implementation) => {
    activeFunctions[`${object === schedulesRepo ? 'schedules' : 'conflicts'}:${name}`] = object[name];
    object[name] = implementation;
  };
  const restoreRepo = mockRepository({
    listTenantsWithMonthlyCandidates: async (client) => { assert.equal(client.scope, 'system'); return [tenantA]; },
    listMonthlyCandidates: async (client) => {
      assert.equal(client.scope, tenantA);
      return [{ contract_id: contractId, tenant_id: tenantA, package_id: packageId }];
    },
    lockMonthlyContract: async (client) => client.scope === tenantA ? ({
      contract_id: contractId, tenant_id: tenantA, branch_id: uuidv7(), family_id: uuidv7(),
      tutor_id: uuidv7(), mode: 'online', room_id: null, meeting_url: null, reference_point: null,
      package_id: packageId, session_duration_min: 60, quota_total: 20, student_ids: [uuidv7()], status: 'active',
    }) : null,
    listSessionsInWindow: async (_client, id) => inserted.filter((row) => row.contract_id === id),
  });
  replace(schedulesRepo, 'listActivePatterns', async () => patterns);
  replace(schedulesRepo, 'insertSession', async (_client, values) => {
    const row = { ...values, starts_at: values.starts_at, ends_at: values.ends_at };
    inserted.push(row);
    return row;
  });
  replace(schedulesRepo, 'insertSessionStudents', async () => {});
  replace(conflictsRepo, 'listPotentialConflicts', async () => []);
  const f = context();
  f.ctx.internal = { async get(_service, path) { assert.equal(path, `/internal/packages/${packageId}`); return { package: { billing_scheme: 'monthly' } }; } };
  f.ctx.enqueueEvent = async (_client, value) => emitted.push(value);
  try {
    const run = buildJobs({}).find((job) => job.taskId === 'SCH-34').run;
    const first = await run(f.ctx);
    const afterFirstCount = inserted.length;
    const second = await run(f.ctx);
    assert.equal(first.sessions_generated, afterFirstCount);
    assert.ok(afterFirstCount > 0 && afterFirstCount <= 28);
    assert.equal(second.sessions_generated, 0);
    assert.equal(inserted.length, afterFirstCount);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].type, EVENTS.SESSION_GENERATED);
    assert.ok(f.tenantTransactions.length >= 3);
  } finally {
    restoreRepo();
    for (const [key, implementation] of Object.entries(activeFunctions)) {
      const [target, name] = key.split(':');
      (target === 'schedules' ? schedulesRepo : conflictsRepo)[name] = implementation;
    }
  }
});

test('SCH-34 skips candidates safely when Master Data cannot verify the package billing scheme', async () => {
  const restore = mockRepository({
    listTenantsWithMonthlyCandidates: async () => [tenantA],
    listMonthlyCandidates: async () => [{ contract_id: uuidv7(), tenant_id: tenantA, package_id: uuidv7() }],
  });
  const f = context();
  f.ctx.internal = { async get() { throw new Error('MDS-26 belum tersedia'); } };
  try {
    const result = await buildJobs({}).find((job) => job.taskId === 'SCH-34').run(f.ctx);
    assert.deepEqual(result, { tenants_scanned: 1, monthly_contracts_scanned: 1, sessions_generated: 0, skipped_unverified: 1 });
    assert.equal(f.tenantTransactions.length, 1);
    assert.equal(f.logs.warn.length, 1);
  } finally { restore(); }
});
