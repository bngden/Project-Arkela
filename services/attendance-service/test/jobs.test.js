'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EVENTS } = require('@arkela/contracts');
const repo = require('../src/jobs.repository');
const { buildJobs } = require('../src/jobs');

const tenantId = '11111111-1111-4111-8111-111111111111';
const sessionId = '22222222-2222-4222-8222-222222222222';

function patchRepo(overrides) {
  const originals = {};
  for (const [name, fn] of Object.entries(overrides)) { originals[name] = repo[name]; repo[name] = fn; }
  return () => { for (const [name, fn] of Object.entries(originals)) repo[name] = fn; };
}

function makeContext() {
  const tenants = [];
  const logs = { info: [], warn: [], error: [] };
  const events = [];
  return {
    events, tenants, logs,
    db: {
      withSystem: async (fn) => fn({ scope: 'system' }),
      withTenant: async (tenant, fn) => { tenants.push(tenant); return fn({ scope: tenant }); },
    },
    logger: Object.fromEntries(Object.keys(logs).map((level) => [level, (...args) => logs[level].push(args)])),
    enqueueEvent: async (_client, event) => events.push(event),
  };
}

test('ATT-13 sampai ATT-15 jobs aktif pada interval spesifikasi', () => {
  const jobs = buildJobs({});
  assert.deepEqual(jobs.map(({ name, everyMs, taskId }) => ({ name, everyMs, taskId })), [
    { name: 'detect-no-show-and-auto-checkout', everyMs: 10 * 60 * 1000, taskId: 'ATT-13' },
    { name: 'pending-evaluation-reminder', everyMs: 30 * 60 * 1000, taskId: 'ATT-14' },
    { name: 'unreviewed-anomaly-alert', everyMs: 60 * 60 * 1000, taskId: 'ATT-15' },
  ]);
  assert.ok(jobs.every((job) => typeof job.run === 'function' && !job.run.notImplemented));
});

test('ATT-13 auto-checkout uses tenant transaction, lock, status transition, and one outbox event', async () => {
  let open = true;
  let updated = false;
  const calls = [];
  const restore = patchRepo({
    listTenantIdsForAutoCheckout: async (client) => {
      assert.equal(client.scope, 'system');
      return open ? [tenantId] : [];
    },
    lockDueAutoCheckouts: async (client, now) => {
      calls.push(['lock', client.scope, now]);
      return open ? [{ session_id: sessionId, tenant_id: tenantId,
        starts_at: new Date(Date.now() - 3 * 60 * 60 * 1000), ends_at: new Date(Date.now() - 2 * 60 * 60 * 1000),
        checked_in_at: new Date(Date.now() - 3 * 60 * 60 * 1000) }] : [];
    },
    markAutoCheckedOut: async (_client, id, _at, duration) => {
      calls.push(['update', id, duration]);
      if (!open) return null;
      open = false; updated = true; return { session_id: id };
    },
    insertAutoCheckoutAttendance: async (_client, values) => { calls.push(['attendance', values]); return { id: 'attendance-1' }; },
  });
  const ctx = makeContext();
  try {
    const run = buildJobs({}).find((job) => job.taskId === 'ATT-13').run;
    const first = await run(ctx);
    const second = await run(ctx);
    assert.equal(first.auto_checked_out, 1);
    assert.equal(first.no_show_deferred, true);
    assert.equal(second.auto_checked_out, 0);
    assert.equal(updated, true);
    assert.equal(ctx.events.length, 1);
    assert.equal(ctx.events[0].type, EVENTS.SESSION_CHECKED_OUT);
    assert.equal(ctx.events[0].data.session_id, sessionId);
    assert.deepEqual(ctx.tenants, [tenantId]);
  } finally { restore(); }
});

test('ATT-14 scans expired evaluations per tenant without duplicate sends when Notification foundation is absent', async () => {
  const locks = [];
  const restore = patchRepo({
    listTenantIdsWithPendingEvaluations: async () => [tenantId],
    tryJobLock: async (client, tenant, name) => { locks.push([client.scope, tenant, name]); return true; },
    listPendingEvaluations: async (client) => { assert.equal(client.scope, tenantId); return [{ session_id: sessionId }]; },
  });
  const ctx = makeContext();
  try {
    const run = buildJobs({}).find((job) => job.taskId === 'ATT-14').run;
    assert.equal((await run(ctx)).candidates, 1);
    assert.equal((await run(ctx)).notifications_sent, 0);
    assert.equal(ctx.events.length, 0);
    assert.deepEqual(locks, [[tenantId, tenantId, 'ATT-14'], [tenantId, tenantId, 'ATT-14']]);
    assert.equal(ctx.tenants.length, 2);
  } finally { restore(); }
});

test('ATT-15 scans old unreviewed anomalies per tenant and does not emit unsupported alerts', async () => {
  const locks = [];
  const restore = patchRepo({
    listTenantIdsWithUnreviewedAnomalies: async () => [tenantId],
    tryJobLock: async (client, tenant, name) => { locks.push([client.scope, tenant, name]); return true; },
    listUnreviewedAnomalies: async (client) => { assert.equal(client.scope, tenantId); return [{ session_id: sessionId }]; },
  });
  const ctx = makeContext();
  try {
    const run = buildJobs({}).find((job) => job.taskId === 'ATT-15').run;
    assert.equal((await run(ctx)).candidates, 1);
    assert.equal((await run(ctx)).alerts_sent, 0);
    assert.equal(ctx.events.length, 0);
    assert.deepEqual(locks, [[tenantId, tenantId, 'ATT-15'], [tenantId, tenantId, 'ATT-15']]);
  } finally { restore(); }
});

test('ATT-14/15 skip a tenant when another worker holds its advisory lock', async () => {
  const restore = patchRepo({
    listTenantIdsWithPendingEvaluations: async () => [tenantId],
    listTenantIdsWithUnreviewedAnomalies: async () => [tenantId],
    tryJobLock: async () => false,
    listPendingEvaluations: async () => { throw new Error('scan should be skipped while locked'); },
    listUnreviewedAnomalies: async () => { throw new Error('scan should be skipped while locked'); },
  });
  const ctx = makeContext();
  try {
    const jobs = buildJobs({});
    assert.equal((await jobs.find((job) => job.taskId === 'ATT-14').run(ctx)).candidates, 0);
    assert.equal((await jobs.find((job) => job.taskId === 'ATT-15').run(ctx)).candidates, 0);
    assert.equal(ctx.events.length, 0);
  } finally { restore(); }
});
