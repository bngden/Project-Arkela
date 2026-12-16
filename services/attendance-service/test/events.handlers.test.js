'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EVENTS, SUBSCRIPTIONS } = require('@arkela/contracts');
const { buildHandlers } = require('../src/events/handlers');
const repo = require('../src/events/attendance-events.repository');

const tenantId = '11111111-1111-4111-8111-111111111111';
const oldSessionId = '22222222-2222-4222-8222-222222222222';

function patchRepo(overrides) {
  const originals = {};
  for (const [name, fn] of Object.entries(overrides)) { originals[name] = repo[name]; repo[name] = fn; }
  return () => { for (const [name, fn] of Object.entries(originals)) repo[name] = fn; };
}

test('ATT-11/12 handlers match subscriptions and require consumer tenant transaction', async () => {
  const handlers = buildHandlers({});
  assert.deepEqual(Object.keys(handlers).sort(), [...SUBSCRIPTIONS.attendance].sort());
  await assert.rejects(handlers[EVENTS.SESSION_CANCELLED]({ type: EVENTS.SESSION_CANCELLED, tenant_id: tenantId, data: { session_id: oldSessionId } }, {}), /transaksi tenant/);
});

test('ATT-11 cancels only an existing run that has not checked in; redelivery is a no-op', async () => {
  let current = { session_id: oldSessionId, tenant_id: tenantId, status: 'no_show', checked_in_at: null };
  let updates = 0;
  const restore = patchRepo({
    findSessionRun: async (_client, id) => id === oldSessionId ? current : null,
    updateRunStatus: async (_client, id, from, to) => {
      if (!current || current.status !== from) return null;
      current = { ...current, status: to }; updates += 1; return current;
    },
  });
  const handler = buildHandlers({})[EVENTS.SESSION_RESCHEDULED];
  const event = { type: EVENTS.SESSION_RESCHEDULED, tenant_id: tenantId, data: {
    old_session_id: oldSessionId, new_session_id: '33333333-3333-4333-8333-333333333333',
  } };
  try {
    const context = { client: {} };
    assert.deepEqual(await handler(event, context), { updated: true });
    assert.deepEqual(await handler(event, context), { updated: false });
    assert.equal(current.status, 'cancelled');
    assert.equal(updates, 1);
  } finally { restore(); }
});

test('ATT-11 keeps a session that already checked in and ATT-12 treats missing runs as no-op', async () => {
  const restore = patchRepo({
    findSessionRun: async (_client, id) => id === oldSessionId
      ? { session_id: id, status: 'ongoing', checked_in_at: new Date() } : null,
    updateRunStatus: async () => { throw new Error('must not update'); },
  });
  const handlers = buildHandlers({});
  try {
    assert.deepEqual(await handlers[EVENTS.SESSION_RESCHEDULED]({
      type: EVENTS.SESSION_RESCHEDULED, tenant_id: tenantId, data: { old_session_id: oldSessionId },
    }, { client: {} }), { updated: false, reason: 'already_checked_in' });
    assert.deepEqual(await handlers[EVENTS.SESSION_CANCELLED]({
      type: EVENTS.SESSION_CANCELLED, tenant_id: tenantId, data: { session_id: '33333333-3333-4333-8333-333333333333' },
    }, { client: {} }), { updated: false });
  } finally { restore(); }
});

test('ATT-12 cancels disputed run when state machine permits the transition', async () => {
  let status = 'disputed';
  const restore = patchRepo({
    findSessionRun: async () => ({ session_id: oldSessionId, status, checked_in_at: new Date() }),
    updateRunStatus: async (_client, _id, from, to) => {
      if (status !== from) return null;
      status = to;
      return { session_id: oldSessionId, status };
    },
  });
  try {
    const handler = buildHandlers({})[EVENTS.SESSION_CANCELLED];
    const result = await handler({
      type: EVENTS.SESSION_CANCELLED, tenant_id: tenantId, data: { session_id: oldSessionId },
    }, { client: {} });
    assert.deepEqual(result, { updated: true });
    assert.equal(status, 'cancelled');
  } finally { restore(); }
});
