'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EVENTS } = require('@arkela/contracts');
const { enqueueEvent } = require('../src/events/outbox');
const { startOutboxRelay } = require('../src/events/relay');

const T = '0193a000-0000-7000-8000-000000000001';
const fakeClient = () => {
  const calls = [];
  return { calls, query: async (sql, params) => { calls.push({ sql, params }); return { rows: [], rowCount: 1 }; } };
};

test('enqueueEvent menulis amplop tervalidasi ke outbox_events', async () => {
  const client = fakeClient();
  const env = await enqueueEvent(client, { producer: 'contract', type: EVENTS.CONTRACT_CANCELLED, tenantId: T, requestId: 'req_1', data: { contract_id: T, reason: 'batal' } });
  assert.equal(client.calls.length, 1);
  assert.match(client.calls[0].sql, /INSERT INTO outbox_events/);
  assert.equal(JSON.parse(client.calls[0].params[3]).event_id, env.event_id);
});

test('enqueueEvent menolak penerbit yang tidak berhak dan payload tidak sah', async () => {
  await assert.rejects(enqueueEvent(fakeClient(), { producer: 'billing', type: EVENTS.CONTRACT_CANCELLED, tenantId: T, data: { contract_id: T, reason: 'x' } }), /tidak berhak/);
  await assert.rejects(enqueueEvent(fakeClient(), { producer: 'contract', type: EVENTS.CONTRACT_CANCELLED, tenantId: T, data: { contract_id: 'bukan-uuid' } }));
});

test('outbox relay menerbitkan baris lalu menandai published_at', async () => {
  const published = [];
  const updates = [];
  const payload = { event_id: T, type: EVENTS.CONTRACT_CANCELLED };
  const db = {
    withTransaction: async (fn) => fn({
      query: async (sql, params) => {
        if (/SELECT id, payload/.test(sql)) return { rows: [{ id: T, payload }] };
        updates.push({ sql, params });
        return { rows: [], rowCount: 1 };
      },
    }),
  };
  const broker = { publish: async (p) => published.push(p) };
  const relay = startOutboxRelay({ db, broker, logger: { error() {} }, intervalMs: 60_000 });
  await relay.tick();
  relay.stop();
  assert.deepEqual(published, [payload]);
  assert.match(updates[0].sql, /published_at = now\(\)/);
});
