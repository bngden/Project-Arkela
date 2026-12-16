'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EVENTS, validateEvent } = require('@arkela/contracts');
const repo = require('../src/modules/check/check.repository');
const service = require('../src/modules/check/check.service');

const tenantId = '11111111-1111-4111-8111-111111111111';
const sessionId = '22222222-2222-4222-8222-222222222222';
const tutorId = '33333333-3333-4333-8333-333333333333';
const studentId = '44444444-4444-4444-8444-444444444444';
const instant = new Date('2026-12-16T04:00:00.000Z');
const session = (overrides = {}) => ({
  id: sessionId, contract_id: '55555555-5555-4555-8555-555555555555', branch_id: '66666666-6666-4666-8666-666666666666',
  tutor_id: tutorId, mode: 'home_visit', status: 'scheduled', starts_at: '2026-12-16T03:50:00.000Z',
  ends_at: '2026-12-16T04:50:00.000Z', is_substitution: false, student_ids: [studentId],
  reference_point: { lat: -7.7956, lng: 110.3695 }, ...overrides,
});
const checkBody = (overrides = {}) => ({
  lat: -7.7956, lng: 110.3695, accuracy_m: 18, device_time: instant.toISOString(),
  samples: [
    { lat: -7.79561, lng: 110.36951, accuracy_m: 20 },
    { lat: -7.79562, lng: 110.36952, accuracy_m: 19 },
    { lat: -7.79563, lng: 110.36953, accuracy_m: 21 },
  ], reason: undefined,
  selfie_base64: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64'),
  selfie_mime_type: 'image/png', ...overrides,
});

function patchRepo(overrides) {
  const originals = {};
  for (const [name, fn] of Object.entries(overrides)) { originals[name] = repo[name]; repo[name] = fn; }
  return () => { for (const [name, fn] of Object.entries(originals)) repo[name] = fn; };
}

function depsFor({ sessionData = session(), repoOverrides = {}, eventList = [] } = {}) {
  return {
    db: { withTenant: async (_tenant, fn) => fn({ query: async () => ({ rows: [] }) }) },
    internal: { get: async (target) => target === 'scheduling' ? sessionData : {} },
    enqueueEvent: async (_client, event) => { eventList.push(event); },
    eventList,
    restore: patchRepo(repoOverrides),
  };
}

test('ATT-01 sukses: jarak dalam radius menyimpan swafoto, presensi, dan outbox tanpa anomali', async () => {
  const events = [];
  const deps = depsFor({ repoOverrides: {
    getSessionRun: async () => null, insertSessionRun: async () => ({}), measureDistance: async () => 150,
    insertAttendance: async (_client, input) => ({ id: input.id, server_time: instant, distance_m: input.distance, anomaly_flags: input.flags }),
    updateCheckedIn: async () => ({}),
  }, eventList: events });
  try {
    const result = await service.checkIn(deps, {
      tenantId, sessionId, tutorId, body: checkBody(), requestId: 'request-1', now: () => instant,
      storage: { uploadSelfie: async () => `tenants/${tenantId}/attendance/${sessionId}/selfie.png` },
    });
    assert.equal(result.status, 'ongoing');
    assert.equal(result.distance_m, 150);
    assert.deepEqual(result.anomaly_flags, []);
    assert.equal(events[0].type, EVENTS.SESSION_CHECKED_IN);
    assert.equal(events[0].data.session_id, sessionId);
  } finally { deps.restore(); }
});

test('ATT-01 menerima luar radius dengan alasan dan menandai OUT_OF_RADIUS', async () => {
  const events = [];
  const deps = depsFor({ repoOverrides: {
    getSessionRun: async () => null, insertSessionRun: async () => ({}), measureDistance: async () => 450,
    insertAttendance: async (_client, input) => ({ id: input.id, server_time: instant, distance_m: input.distance, anomaly_flags: input.flags }),
    updateCheckedIn: async () => ({}),
  }, eventList: events });
  try {
    const result = await service.checkIn(deps, {
      tenantId, sessionId, tutorId, body: checkBody({ reason: 'Lokasi rumah siswa berubah.' }), now: () => instant,
      storage: { uploadSelfie: async () => 'key' },
    });
    assert.deepEqual(result.anomaly_flags, ['OUT_OF_RADIUS']);
    assert.equal(events.length, 1);
  } finally { deps.restore(); }
});

test('ATT-01 menolak luar radius tanpa alasan dan sesi on_hold', async () => {
  const outside = depsFor({ repoOverrides: {
    getSessionRun: async () => null, insertSessionRun: async () => ({}), measureDistance: async () => 450,
  } });
  try {
    await assert.rejects(service.checkIn(outside, {
      tenantId, sessionId, tutorId, body: checkBody(), now: () => instant,
      storage: { uploadSelfie: async () => 'key' },
    }), (err) => err.code === 'VALIDATION_ERROR');
  } finally { outside.restore(); }
  const held = depsFor({ sessionData: session({ status: 'on_hold' }) });
  try {
    await assert.rejects(service.checkIn(held, {
      tenantId, sessionId, tutorId, body: checkBody(), now: () => instant,
      storage: { uploadSelfie: async () => 'key' },
    }), (err) => err.code === 'QUOTA_LOCKED');
  } finally { held.restore(); }
});

test('ATT-01 menolak akun tentor yang profilnya bukan tentor penugasan sesi', async () => {
  const deps = depsFor({ sessionData: session({ tutor_id: '88888888-8888-4888-8888-888888888888' }) });
  deps.internal.get = async (target) => target === 'scheduling'
    ? session({ tutor_id: '88888888-8888-4888-8888-888888888888' })
    : { id: '99999999-9999-4999-8999-999999999999', user_id: tutorId };
  try {
    await assert.rejects(service.checkIn(deps, {
      tenantId, sessionId, tutorId, body: checkBody(), now: () => instant,
      storage: { uploadSelfie: async () => 'key' },
    }), (err) => err.code === 'FORBIDDEN');
  } finally { deps.restore(); }
});

test('ATT-01 menandai anomali akurasi, GPS statis, dan keterlambatan', () => {
  const flags = service.anomalyFlags({
    distance: 42, policy: { radius_m: 200, accuracy_tolerance_m: 100, late_tolerance_min: 10 },
    accuracy: 140,
    samples: [{ lat: -7.7, lng: 110.3 }, { lat: -7.7, lng: 110.3 }, { lat: -7.7, lng: 110.3 }],
    deviceTime: '2026-12-16T04:00:00.000Z', serverTime: new Date('2026-12-16T04:20:00.000Z'),
    startsAt: '2026-12-16T04:00:00.000Z',
  });
  assert.deepEqual(flags, ['LOW_ACCURACY', 'MOCK_SUSPECTED', 'LATE', 'OFFLINE_SYNC']);
});

test('ATT-02 menyimpan check-out, mengubah status, dan menerbitkan session.checked_out', async () => {
  const events = [];
  const run = { session_id: sessionId, tutor_id: tutorId, mode: 'home_visit', status: 'ongoing', starts_at: '2026-12-16T03:00:00Z', ends_at: '2026-12-16T04:00:00Z', checked_in_at: '2026-12-16T03:00:00Z' };
  const deps = depsFor({ sessionData: session({ status: 'ongoing' }), repoOverrides: {
    getSessionRun: async () => run, findAttendance: async () => ({ server_time: run.checked_in_at }),
    measureDistance: async () => 20, insertAttendance: async (_client, input) => ({ server_time: instant, anomaly_flags: input.flags }),
    updateCheckedOut: async () => run,
  }, eventList: events });
  try {
    const result = await service.checkOut(deps, {
      tenantId, sessionId, tutorId, body: { ...checkBody(), reason: undefined }, requestId: 'r', now: () => instant,
    });
    assert.equal(result.status, 'done');
    assert.equal(result.actual_duration_min, 60);
    assert.equal(events[0].type, EVENTS.SESSION_CHECKED_OUT);
  } finally { deps.restore(); }
});

test('ATT-03 payload cocok dengan kontrak dan handler Scheduling, event hanya diterbitkan sekali', async () => {
  const events = [];
  const run = { session_id: sessionId, tenant_id: tenantId, contract_id: session().contract_id, branch_id: session().branch_id,
    tutor_id: tutorId, mode: 'home_visit', is_substitution: false, starts_at: session().starts_at, status: 'done',
    student_ids: [studentId], actual_duration_min: 55 };
  const deps = depsFor({ repoOverrides: {
    getSessionRun: async () => run, insertReport: async () => ({}), replaceStudentEvaluations: async () => {}, markReported: async () => ({}),
  }, eventList: events });
  try {
    const result = await service.submitReport(deps, {
      tenantId, sessionId, tutorId, requestId: 'r', now: () => instant,
      body: { photo_keys: [], students: [{ student_id: studentId, attendance: 'present', understanding_score: 4, note_for_parent: 'Baik.' }] },
    });
    assert.equal(result.status, 'reported');
    assert.equal(events.length, 1);
    assert.equal(events[0].type, EVENTS.SESSION_REPORTED);
    const data = events[0].data;
    assert.equal(data.actual_duration_min, 55);
    assert.equal(data.students[0].student_id, studentId);
    assert.doesNotThrow(() => validateEvent({
      event_id: '77777777-7777-4777-8777-777777777777', type: events[0].type, version: 1,
      occurred_at: instant.toISOString(), tenant_id: tenantId, request_id: 'r', producer: 'attendance', data,
    }));
  } finally { deps.restore(); }
});

test('ATT-04 mengizinkan edit sebelum batas 2 jam dan menolak setelahnya', async () => {
  const report = { editable_until: '2026-12-16T06:00:00.000Z', tutor_id: tutorId, student_ids: [studentId] };
  const deps = depsFor({ repoOverrides: {
    getReportContext: async () => report, updateReport: async () => ({}), replaceStudentEvaluations: async () => {},
  } });
  const body = { photo_keys: [], students: [{ student_id: studentId, attendance: 'present', understanding_score: 5 }] };
  try {
    const result = await service.updateReport(deps, { tenantId, sessionId, tutorId, body, now: () => instant });
    assert.equal(result.status, 'reported');
    await assert.rejects(service.updateReport(deps, {
      tenantId, sessionId, tutorId, body, now: () => new Date('2026-12-16T06:00:01.000Z'),
    }), (err) => err.code === 'CONFLICT');
  } finally { deps.restore(); }
});
