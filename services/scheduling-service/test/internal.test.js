'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/modules/internal/internal.service');
const { sessionParamsSchema, conflictCheckSchema, sessionStatsQuerySchema } = require('../src/modules/internal/internal.schemas');

const tenantId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const sessionId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const branchId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const tutorId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const studentId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const roomId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

function makeClient({ session = null, students = [], conflicts = [], stats = [] } = {}) {
  const queries = [];
  return {
    queries,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      queries.push({ sql: normalized, params });
      if (normalized.startsWith('SELECT s.id, s.tenant_id')) return { rows: session ? [session] : [] };
      if (normalized.startsWith('SELECT student_id FROM session_students')) return { rows: students.map((id) => ({ student_id: id })) };
      if (normalized.startsWith('SELECT s.id, s.branch_id')) return { rows: conflicts };
      if (normalized.startsWith('SELECT branch_id, mode')) return { rows: stats };
      return { rows: [] };
    },
  };
}

function depsFor(client, tenantCalls = []) {
  return { db: { withTenant: (id, fn) => { tenantCalls.push(id); return fn(client); } } };
}

test('SCH-19 mengembalikan data sesi untuk presensi beserta titik acuan dan siswa', async () => {
  const client = makeClient({
    session: { id: sessionId, branch_id: branchId, tutor_id: tutorId, starts_at: '2026-12-20T09:00:00Z', ends_at: '2026-12-20T10:00:00Z', mode: 'home_visit', status: 'scheduled', reference_point: { lat: -6.2, lng: 106.8 } },
    students: [studentId],
  });
  const tenantCalls = [];
  const result = await service.getSessionForAttendance(depsFor(client, tenantCalls), { tenantId, id: sessionId });
  assert.equal(result.id, sessionId);
  assert.equal(result.status, 'scheduled');
  assert.deepEqual(result.reference_point, { lat: -6.2, lng: 106.8 });
  assert.deepEqual(result.student_ids, [studentId]);
  assert.deepEqual(tenantCalls, [tenantId]);
});

test('SCH-19 mengembalikan not found untuk sesi yang tidak ada', async () => {
  await assert.rejects(service.getSessionForAttendance(depsFor(makeClient()), { tenantId, id: sessionId }),
    (error) => error.code === 'NOT_FOUND');
});

test('SCH-20 mendeteksi bentrok tentor, siswa, dan ruangan dalam tenant', async () => {
  const client = makeClient({ conflicts: [{
    id: '99999999-9999-4999-8999-999999999999', branch_id: branchId, room_id: roomId,
    tutor_id: tutorId, starts_at: '2026-12-21T03:15:00.000Z', ends_at: '2026-12-21T04:15:00.000Z', student_ids: [studentId],
  }] });
  const tenantCalls = [];
  const result = await service.checkConflicts(depsFor(client, tenantCalls), {
    tenantId,
    input: {
      branch_id: branchId, room_id: roomId, tutor_id: tutorId, student_ids: [studentId],
      schedule: [{ weekday: 1, start_time: '10:00', end_time: '11:00' }],
      start_date: '2026-12-21', sessions_count: 1, duration_min: 60, timezone: 'Asia/Jakarta', holidays: [],
    },
  });
  assert.equal(result.ok, false);
  assert.equal(result.conflicts.length, 1);
  assert.deepEqual(result.conflicts[0].reasons.sort(), ['room_overlap', 'student_overlap', 'tutor_overlap']);
  assert.deepEqual(tenantCalls, [tenantId]);
  assert.deepEqual(client.queries[0].params.slice(2), [tutorId, roomId, [studentId]]);
});

test('SCH-20 mengembalikan ok bila tidak ada bentrok dan mendeteksi jeda perjalanan', async () => {
  const emptyClient = makeClient();
  const clear = await service.checkConflicts(depsFor(emptyClient), {
    tenantId,
    input: {
      branch_id: branchId, room_id: roomId, tutor_id: tutorId, student_ids: [],
      schedule: [{ weekday: 1, start_time: '10:00', end_time: '11:00' }],
      start_date: '2026-12-21', sessions_count: 1, duration_min: 60, timezone: 'Asia/Jakarta', holidays: [],
    },
  });
  assert.deepEqual(clear, { ok: true, conflicts: [] });

  const travelClient = makeClient({ conflicts: [{
    id: '99999999-9999-4999-8999-999999999999', branch_id: '88888888-8888-4888-8888-888888888888',
    room_id: null, tutor_id: tutorId, starts_at: '2026-12-21T02:00:00.000Z', ends_at: '2026-12-21T02:45:00.000Z', student_ids: [],
  }] });
  const travel = await service.checkConflicts(depsFor(travelClient), {
    tenantId,
    input: {
      branch_id: branchId, room_id: roomId, tutor_id: tutorId, student_ids: [],
      schedule: [{ weekday: 1, start_time: '10:00', end_time: '11:00' }],
      start_date: '2026-12-21', sessions_count: 1, duration_min: 60, timezone: 'Asia/Jakarta', holidays: [],
    },
  });
  assert.equal(travel.ok, false);
  assert.deepEqual(travel.conflicts[0].reasons, ['tutor_travel_buffer']);
});

test('SCH-21 mengembalikan agregat sesi per cabang dan mode dengan filter periode', async () => {
  const client = makeClient({ stats: [
    { branch_id: branchId, mode: 'branch', session_count: 12, scheduled_count: 3, on_hold_count: 1, ongoing_count: 0, done_count: 2, reported_count: 4, disputed_count: 1, cancelled_count: 1, no_show_count: 0 },
    { branch_id: branchId, mode: 'online', session_count: 8, scheduled_count: 2, on_hold_count: 0, ongoing_count: 1, done_count: 1, reported_count: 3, disputed_count: 0, cancelled_count: 0, no_show_count: 1 },
  ] });
  const result = await service.getSessionStats(depsFor(client), {
    tenantId, filters: { start_date: '2026-12-01', end_date: '2026-12-31', branch_id: branchId },
  });
  assert.equal(result.items.length, 2);
  assert.equal(result.totals.session_count, 20);
  assert.equal(result.totals.reported_count, 7);
  assert.deepEqual(client.queries[0].params, ['2026-12-01', '2026-12-31', branchId]);
});

test('skema endpoint internal menolak input invalid dan rentang tanggal tidak lengkap', () => {
  assert.equal(sessionParamsSchema.safeParse({ id: 'bad' }).success, false);
  assert.equal(conflictCheckSchema.safeParse({}).success, false);
  assert.equal(sessionStatsQuerySchema.safeParse({ start_date: '2026-12-01' }).success, false);
  assert.equal(sessionStatsQuerySchema.safeParse({ start_date: '2026-12-31', end_date: '2026-12-01' }).success, false);
});
