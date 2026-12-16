'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EVENTS, SUBSCRIPTIONS } = require('@arkela/contracts');
const { uuidv7 } = require('@arkela/common');
const repo = require('../src/events/events.repository');
const { buildHandlers } = require('../src/events/handlers');

const tenantId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const contractId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const tutorId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const studentId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

function fixture() {
  const sessions = new Map();
  const applications = [{ id: uuidv7(), tutor_id: tutorId, status: 'submitted' }];
  const jobOrders = [{ id: uuidv7(), contract_id: contractId, status: 'open' }];
  const histories = [];
  const patterns = [];
  const emitted = [];
  const warnings = [];
  let snapshot = null;
  const originals = {};
  const replace = (name, fn) => { originals[name] = repo[name]; repo[name] = fn; };

  replace('upsertContractSnapshot', async (_client, receivedTenant, data) => {
    snapshot = { contract_id: data.contract_id, tenant_id: receivedTenant, ...data };
    return snapshot;
  });
  replace('updateContractSnapshot', async (_client, id, changes) => {
    if (snapshot && snapshot.contract_id === id) Object.assign(snapshot, changes);
    return snapshot;
  });
  replace('updateScheduledTutor', async (_client, id, newTutor, effectiveFrom) => {
    const changed = [];
    for (const session of sessions.values()) {
      if (session.contract_id === id && session.status === 'scheduled' && Date.parse(session.starts_at) >= Date.parse(effectiveFrom)
          && session.tutor_id !== newTutor) {
        session.tutor_id = newTutor;
        changed.push(session);
      }
    }
    return changed;
  });
  replace('listContractSessions', async (_client, id) => [...sessions.values()].filter((item) => item.contract_id === id));
  replace('insertSchedulePattern', async (_client, value) => { const row = { ...value }; patterns.push(row); return row; });
  replace('listActivePatterns', async () => patterns);
  replace('insertSession', async (_client, value) => {
    const row = { ...value, status: 'scheduled' };
    sessions.set(row.id, row);
    return row;
  });
  replace('insertSessionStudents', async () => {});
  replace('listFutureContractSessions', async (_client, id, statuses = ['scheduled', 'on_hold']) => [...sessions.values()]
    .filter((item) => item.contract_id === id && statuses.includes(item.status) && Date.parse(item.starts_at) >= Date.now()));
  replace('listOpenJobOrders', async (_client, id) => jobOrders.filter((item) => item.contract_id === id && item.status === 'open'));
  replace('cancelJobOrder', async (_client, id) => {
    const item = jobOrders.find((row) => row.id === id && row.status === 'open');
    if (!item) return null;
    item.status = 'cancelled'; return item;
  });
  replace('withdrawSubmittedApplications', async (_client, id) => {
    const rows = applications.filter((item) => item.tutor_id === id && item.status === 'submitted');
    rows.forEach((item) => { item.status = 'withdrawn'; }); return rows;
  });
  replace('listUpcomingTutorSessions', async (_client, id) => [...sessions.values()].filter((item) => item.tutor_id === id && item.status === 'scheduled'));
  replace('getSession', async (_client, id) => sessions.get(id) || null);
  replace('updateSessionStatus', async (_client, id, status, fields = {}) => {
    const item = sessions.get(id);
    if (!item || item.status === status) return null;
    Object.assign(item, { status });
    if (fields.reportedAt) item.reported_at = fields.reportedAt;
    if (status === 'cancelled') item.cancel_reason = fields.reason;
    return item;
  });
  replace('insertStatusHistory', async (_client, value) => { histories.push(value); return value; });
  replace('getNextStudentSession', async (_client, id, student) => [...sessions.values()]
    .find((item) => item.contract_id === id && item.status === 'scheduled' && item.student_ids.includes(student)) || null);
  replace('getContractSnapshot', async () => snapshot);
  replace('getLatestSessionLocalDate', async () => null);

  const client = { async query() { return { rows: [] }; } };
  const deps = { enqueueEvent: async (_client, event) => { emitted.push(event); } };
  const logger = { warn: (...args) => warnings.push(args), info() {} };
  const addSession = (status, { contract = contractId, tutor = tutorId, start = new Date(Date.now() + 86400000), students = [studentId] } = {}) => {
    const item = { id: uuidv7(), tenant_id: tenantId, branch_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      contract_id: contract, tutor_id: tutor, status, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 3600000).toISOString(),
      student_ids: students };
    sessions.set(item.id, item);
    return item;
  };
  return {
    deps, context: { client, logger }, sessions, applications, jobOrders, histories, patterns, emitted, warnings,
    addSession,
    cleanup() { for (const [name, fn] of Object.entries(originals)) repo[name] = fn; },
  };
}

function event(type, data, eventId = uuidv7()) {
  return { event_id: eventId, type, tenant_id: tenantId, request_id: 'event-test', data };
}

test('SCH-22..32 handler catalog matches the subscribed event catalog and is implemented', () => {
  const handlers = buildHandlers({});
  assert.deepEqual(Object.keys(handlers).sort(), [...SUBSCRIPTIONS.scheduling].sort());
  assert.equal(Object.values(handlers).some((handler) => handler.notImplemented), false);
});

test('event handlers fail closed without a tenant ID and consumer transaction client', async () => {
  const handler = buildHandlers({})[EVENTS.SESSION_CHECKED_IN];
  const value = event(EVENTS.SESSION_CHECKED_IN, { session_id: uuidv7() });
  await assert.rejects(handler({ ...value, tenant_id: null }, { client: {} }), /wajib memiliki tenant_id/);
  await assert.rejects(handler(value, {}), /transaksi tenant/);
});

test('SCH-22 upserts snapshot and generates fixed active contract sessions once', async () => {
  const f = fixture();
  try {
    const handlers = buildHandlers(f.deps);
    const data = {
      contract_id: contractId, branch_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', family_id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
      tutor_id: tutorId, mode: 'online', room_id: null, meeting_url: null, reference_point: null,
      session_duration_min: 60, quota_total: 2, student_ids: [studentId], status: 'active',
      schedule_type: 'fixed', schedule: [{ weekday: new Date('2026-12-21T00:00:00Z').getUTCDay(), start_time: '10:00', end_time: '11:00' }],
      start_date: '2026-12-21',
    };
    const value = event(EVENTS.CONTRACT_CREATED, data);
    await handlers[EVENTS.CONTRACT_CREATED](value, f.context);
    await handlers[EVENTS.CONTRACT_CREATED](value, f.context);
    assert.equal(f.sessions.size, 2);
    assert.equal(f.patterns.length, 1);
    assert.equal(f.emitted.filter((item) => item.type === EVENTS.SESSION_GENERATED).length, 1);
    assert.equal(f.deps && f.sessions.values().next().value.tenant_id, tenantId);
  } finally { f.cleanup(); }
});

test('SCH-23 updates snapshot and only future scheduled sessions for a permanent tutor change', async () => {
  const f = fixture();
  const future = f.addSession('scheduled');
  const old = f.addSession('scheduled', { start: new Date(Date.now() - 86400000) });
  try {
    const handler = buildHandlers(f.deps)[EVENTS.CONTRACT_UPDATED];
    const value = event(EVENTS.CONTRACT_UPDATED, {
      contract_id: contractId, changes: { tutor_id: '99999999-9999-4999-8999-999999999999' },
      effective_from: new Date(Date.now()).toISOString(),
    });
    await handler(value, f.context);
    await handler(value, f.context);
    assert.equal(future.tutor_id, '99999999-9999-4999-8999-999999999999');
    assert.equal(old.tutor_id, tutorId);
    assert.equal(f.histories.length, 0);
  } finally { f.cleanup(); }
});

test('SCH-24 cancels upcoming scheduled/on_hold sessions and open job orders once', async () => {
  const f = fixture();
  f.addSession('scheduled');
  f.addSession('on_hold');
  f.addSession('done');
  try {
    const handler = buildHandlers(f.deps)[EVENTS.CONTRACT_CANCELLED];
    const value = event(EVENTS.CONTRACT_CANCELLED, { contract_id: contractId, reason: 'Kontrak dihentikan.' });
    await handler(value, f.context);
    await handler(value, f.context);
    assert.equal([...f.sessions.values()].filter((item) => item.status === 'cancelled').length, 2);
    assert.equal(f.histories.length, 2);
    assert.equal(f.emitted.filter((item) => item.type === EVENTS.SESSION_CANCELLED).length, 2);
    assert.equal(f.jobOrders[0].status, 'cancelled');
  } finally { f.cleanup(); }
});

test('SCH-25 withdraws submitted applications and warns about the tutor upcoming sessions', async () => {
  const f = fixture();
  f.addSession('scheduled');
  try {
    const handler = buildHandlers(f.deps)[EVENTS.TUTOR_STATUS_CHANGED];
    const value = event(EVENTS.TUTOR_STATUS_CHANGED, { tutor_id: tutorId, user_id: null, from: 'approved', to: 'suspended' });
    await handler(value, f.context);
    await handler(value, f.context);
    assert.equal(f.applications[0].status, 'withdrawn');
    assert.equal(f.warnings.length, 2);
  } finally { f.cleanup(); }
});

test('SCH-26 moves checked-in scheduled sessions to ongoing with one history row', async () => {
  const f = fixture();
  const session = f.addSession('scheduled');
  try {
    const handler = buildHandlers(f.deps)[EVENTS.SESSION_CHECKED_IN];
    const value = event(EVENTS.SESSION_CHECKED_IN, { session_id: session.id, contract_id: contractId, tutor_id: tutorId, mode: 'online', checked_in_at: new Date().toISOString(), anomaly_flags: [] });
    await handler(value, f.context); await handler(value, f.context);
    assert.equal(session.status, 'ongoing');
    assert.equal(f.histories.length, 1);
  } finally { f.cleanup(); }
});

test('SCH-27 reports session from ongoing through done with the state-machine history', async () => {
  const f = fixture();
  const session = f.addSession('ongoing');
  try {
    const handler = buildHandlers(f.deps)[EVENTS.SESSION_REPORTED];
    const value = event(EVENTS.SESSION_REPORTED, { session_id: session.id, reported_at: new Date().toISOString() });
    await handler(value, f.context); await handler(value, f.context);
    assert.equal(session.status, 'reported');
    assert.deepEqual(f.histories.map((item) => [item.from_status, item.to_status]), [['ongoing', 'done'], ['done', 'reported']]);
    assert.ok(session.reported_at);
  } finally { f.cleanup(); }
});

test('SCH-28 sets no_show once and SCH-29 moves reported to disputed once', async () => {
  const f = fixture();
  const noShow = f.addSession('scheduled');
  const disputed = f.addSession('reported');
  try {
    const handlers = buildHandlers(f.deps);
    const noShowEvent = event(EVENTS.SESSION_NO_SHOW, { session_id: noShow.id, contract_id: contractId, tutor_id: tutorId });
    await handlers[EVENTS.SESSION_NO_SHOW](noShowEvent, f.context); await handlers[EVENTS.SESSION_NO_SHOW](noShowEvent, f.context);
    const disputeEvent = event(EVENTS.ATTENDANCE_DISPUTED, { session_id: disputed.id, contract_id: contractId, tutor_id: tutorId, student_ids: [studentId], reason: 'Presensi tidak sesuai.' });
    await handlers[EVENTS.ATTENDANCE_DISPUTED](disputeEvent, f.context); await handlers[EVENTS.ATTENDANCE_DISPUTED](disputeEvent, f.context);
    assert.equal(noShow.status, 'no_show');
    assert.equal(disputed.status, 'disputed');
    assert.equal(f.histories.length, 2);
  } finally { f.cleanup(); }
});

test('SCH-30 resolves disputes to reported or cancelled with a single history row', async () => {
  const f = fixture();
  const approved = f.addSession('disputed');
  const cancelled = f.addSession('disputed');
  try {
    const handler = buildHandlers(f.deps)[EVENTS.ATTENDANCE_RESOLVED];
    const ok = event(EVENTS.ATTENDANCE_RESOLVED, { session_id: approved.id, decision: 'approved' });
    const stop = event(EVENTS.ATTENDANCE_RESOLVED, { session_id: cancelled.id, decision: 'cancelled' });
    await handler(ok, f.context); await handler(ok, f.context);
    await handler(stop, f.context); await handler(stop, f.context);
    assert.equal(approved.status, 'reported');
    assert.equal(cancelled.status, 'cancelled');
    assert.equal(f.histories.length, 2);
  } finally { f.cleanup(); }
});

test('SCH-31 moves the next scheduled session for the exhausted student to on_hold once', async () => {
  const f = fixture();
  const session = f.addSession('scheduled');
  try {
    const handler = buildHandlers(f.deps)[EVENTS.QUOTA_EXHAUSTED];
    const value = event(EVENTS.QUOTA_EXHAUSTED, { contract_id: contractId, student_id: studentId, balance: 0, unpaid_invoice_id: uuidv7() });
    await handler(value, f.context); await handler(value, f.context);
    assert.equal(session.status, 'on_hold');
    assert.equal(f.histories.length, 1);
  } finally { f.cleanup(); }
});

test('SCH-32 resumes held sessions and generates added quota; the common inbox deduplicates redelivery', async () => {
  const f = fixture();
  const held = f.addSession('on_hold');
  const weekday = new Date().getUTCDay();
  const pattern = { id: uuidv7(), weekday, start_time: '23:00', end_time: '23:30' };
  f.patterns.push(pattern);
  const nowDate = new Date();
  const data = {
    contract_id: contractId, invoice_id: uuidv7(), quota_added: 1,
    snapshot: { contract_id: contractId, tenant_id: tenantId, branch_id: held.branch_id, family_id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
      tutor_id: tutorId, mode: 'online', room_id: null, meeting_url: null, reference_point: null,
      session_duration_min: 30, quota_total: 4, student_ids: [studentId], status: 'active' },
  };
  const type = EVENTS.INVOICE_PAID;
  const value = event(type, data);
  const processed = new Set();
  const inboxDeliver = async () => {
    if (processed.has(value.event_id)) return;
    processed.add(value.event_id);
    await buildHandlers(f.deps)[type](value, f.context);
  };
  try {
    // Invoice event shape has no schedule snapshot; the stored scheduling snapshot is the source of schedule metadata.
    Object.assign(data, { contract_id: contractId });
    const getSnapshot = repo.getContractSnapshot;
    repo.getContractSnapshot = async () => data.snapshot;
    const originalLatest = repo.getLatestSessionLocalDate;
    repo.getLatestSessionLocalDate = async () => nowDate.toISOString().slice(0, 10);
    await inboxDeliver(); await inboxDeliver();
    assert.equal(held.status, 'scheduled');
    assert.equal(f.histories.length, 1);
    assert.equal(f.emitted.filter((item) => item.type === EVENTS.SESSION_GENERATED).length, 1);
    assert.equal(f.sessions.size, 2);
    repo.getContractSnapshot = getSnapshot;
    repo.getLatestSessionLocalDate = originalLatest;
  } finally { f.cleanup(); }
});
