'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EVENTS, SUBSCRIPTIONS } = require('@arkela/contracts');
const { buildHandlers } = require('../src/events/handlers');

const tenantId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const contractId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const tutorId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function createState(contract) {
  const events = [];
  const histories = [];
  const client = {
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (normalized.startsWith('SELECT * FROM contracts WHERE id =')) {
        return { rows: contract ? [{ ...contract }] : [] };
      }
      if (normalized.startsWith('UPDATE contracts SET tutor_id')) {
        contract.tutor_id = params[1];
        return { rows: [{ ...contract }] };
      }
      if (normalized.startsWith('UPDATE contracts SET status')) {
        contract.status = params[1];
        return { rows: [{ ...contract }] };
      }
      if (normalized.startsWith('INSERT INTO contract_status_histories')) {
        histories.push({ from_status: params[3], to_status: params[4], reason: params[5] });
        return { rows: [] };
      }
      return { rows: [] };
    },
  };
  const deps = { enqueueEvent: async (_client, event) => events.push(event) };
  return { client, deps, contract, events, histories };
}

function makeEvent(type, data) {
  return { type, event_id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', tenant_id: tenantId, request_id: 'req-event', data };
}

test('daftar handler CRM-14..17 sama dengan SUBSCRIPTIONS dan semuanya aktif', () => {
  const handlers = buildHandlers({});
  assert.deepEqual(Object.keys(handlers).sort(), [...SUBSCRIPTIONS.contract].sort());
  assert.equal(Object.values(handlers).some((handler) => handler.notImplemented), false);
});

test('CRM-14 menetapkan tentor dan mengubah open menjadi tentative sekali saja', async () => {
  const state = createState({ id: contractId, status: 'open', schedule_type: 'tentative', tutor_id: null });
  const handler = buildHandlers(state.deps)[EVENTS.JOB_ORDER_FILLED];
  const event = makeEvent(EVENTS.JOB_ORDER_FILLED, { contract_id: contractId, tutor_id: tutorId });

  await handler(event, { client: state.client });
  await handler(event, { client: state.client });

  assert.equal(state.contract.tutor_id, tutorId);
  assert.equal(state.contract.status, 'tentative');
  assert.equal(state.histories.length, 1);
  assert.equal(state.events.length, 1);
  assert.equal(state.events[0].type, EVENTS.CONTRACT_STATUS_CHANGED);
});

test('CRM-14 kontrak fixed tetap open sampai schedule.confirmed', async () => {
  const state = createState({ id: contractId, status: 'open', schedule_type: 'fixed', tutor_id: null });
  await buildHandlers(state.deps)[EVENTS.JOB_ORDER_FILLED](
    makeEvent(EVENTS.JOB_ORDER_FILLED, { contract_id: contractId, tutor_id: tutorId }), { client: state.client },
  );
  assert.equal(state.contract.status, 'open');
  assert.equal(state.contract.tutor_id, tutorId);
  assert.equal(state.events.length, 0);
});

test('CRM-15 mengaktifkan kontrak dan pemanggilan ulang tidak menggandakan riwayat/event', async () => {
  const state = createState({ id: contractId, status: 'tentative', schedule_type: 'fixed', tutor_id: null });
  const event = makeEvent(EVENTS.SCHEDULE_CONFIRMED, { contract_id: contractId, tutor_id: tutorId, first_session_at: '2026-12-20T09:00:00Z', sessions_generated: 8 });
  const handler = buildHandlers(state.deps)[EVENTS.SCHEDULE_CONFIRMED];
  await handler(event, { client: state.client });
  await handler(event, { client: state.client });
  assert.equal(state.contract.status, 'active');
  assert.equal(state.contract.tutor_id, tutorId);
  assert.equal(state.histories.length, 1);
  assert.equal(state.events.length, 1);
});

test('CRM-16 membuka kembali kontrak paused saat invoice dibayar, idempoten pada pengulangan', async () => {
  const state = createState({ id: contractId, status: 'paused', schedule_type: 'fixed', tutor_id: tutorId });
  const event = makeEvent(EVENTS.INVOICE_PAID, { invoice_id: tutorId, number: 'INV-1', family_id: tutorId, contract_id: contractId, student_ids: [], quota_added: 8, receipt_id: null });
  const handler = buildHandlers(state.deps)[EVENTS.INVOICE_PAID];
  await handler(event, { client: state.client });
  await handler(event, { client: state.client });
  assert.equal(state.contract.status, 'active');
  assert.equal(state.histories.length, 1);
  assert.equal(state.events.length, 1);
});

test('CRM-16 mengabaikan invoice tanpa penambahan kuota', async () => {
  const state = createState({ id: contractId, status: 'paused', schedule_type: 'fixed', tutor_id: tutorId });
  await buildHandlers(state.deps)[EVENTS.INVOICE_PAID](
    makeEvent(EVENTS.INVOICE_PAID, { invoice_id: tutorId, number: 'INV-1', family_id: tutorId, contract_id: contractId, student_ids: [], quota_added: 0, receipt_id: null }),
    { client: state.client },
  );
  assert.equal(state.contract.status, 'paused');
  assert.equal(state.histories.length, 0);
});

test('CRM-17 hard-lock kontrak saat invoice belum lunas dan tidak mengulang transisi', async () => {
  const state = createState({ id: contractId, status: 'active', schedule_type: 'fixed', tutor_id: tutorId });
  const event = makeEvent(EVENTS.QUOTA_EXHAUSTED, { contract_id: contractId, student_id: tutorId, balance: 0, unpaid_invoice_id: tutorId });
  const handler = buildHandlers(state.deps)[EVENTS.QUOTA_EXHAUSTED];
  await handler(event, { client: state.client });
  await handler(event, { client: state.client });
  assert.equal(state.contract.status, 'paused');
  assert.equal(state.histories.length, 1);
  assert.equal(state.events.length, 1);
});

test('CRM-17 tidak menjeda kontrak bila tidak ada invoice perpanjangan tertunggak', async () => {
  const state = createState({ id: contractId, status: 'active', schedule_type: 'fixed', tutor_id: tutorId });
  await buildHandlers(state.deps)[EVENTS.QUOTA_EXHAUSTED](
    makeEvent(EVENTS.QUOTA_EXHAUSTED, { contract_id: contractId, student_id: tutorId, balance: 0, unpaid_invoice_id: null }),
    { client: state.client },
  );
  assert.equal(state.contract.status, 'active');
  assert.equal(state.histories.length, 0);
});
