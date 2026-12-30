'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { uuidv7 } = require('@arkela/common');
const service = require('../src/modules/schedules/schedules.service');
const { confirmScheduleBodySchema } = require('../src/modules/schedules/schedules.schemas');

const tenantId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const contractId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const branchId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const tutorId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const studentId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const roomId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

const contract = {
  id: contractId, status: 'tentative', branch_id: branchId, tutor_id: tutorId,
  schedule_type: 'tentative', schedule: [{ weekday: 1, start_time: '10:00', end_time: '11:30' }],
  start_date: '2026-12-21', session_duration_min: 90, quota_total: 2,
  room_id: roomId, mode: 'branch', student_ids: [studentId], reference_point: null, meeting_url: null,
};

function depsFor({ sourceContract = contract, snapshot = { contract_id: contractId, status: 'tentative' },
  sessions = [], conflicts = [] } = {}) {
  const queries = [];
  const client = {
    queries,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      queries.push({ sql: normalized, params });
      if (normalized.startsWith('SELECT * FROM contract_snapshots')) return { rows: snapshot ? [snapshot] : [] };
      if (normalized.startsWith('SELECT id, starts_at, ends_at, status FROM sessions')) return { rows: sessions };
      if (normalized.startsWith('SELECT s.id, s.branch_id')) return { rows: conflicts };
      if (normalized.startsWith('INSERT INTO schedule_patterns')) return { rows: [{ id: uuidv7(), weekday: params[3] }] };
      if (normalized.startsWith('INSERT INTO sessions')) return { rows: [{ id: uuidv7(), starts_at: params[8], ends_at: params[9], status: 'scheduled' }] };
      if (normalized.startsWith('INSERT INTO session_students')) return { rows: [] };
      if (normalized.startsWith('UPDATE contract_snapshots')) return { rows: [{ ...snapshot, status: 'active', tutor_id: params[1] }] };
      if (normalized.startsWith('INSERT INTO outbox_events')) return { rows: [] };
      return { rows: [] };
    },
  };
  const internalCalls = [];
  const deps = {
    client, queries,
    db: { withTenant: (id, fn) => { assert.equal(id, tenantId); return fn(client); } },
    internal: {
      async get(target, path, options) {
        internalCalls.push({ target, path, options });
        if (target === 'contract') return sourceContract;
        if (target === 'masterdata') return { id: tutorId, user_id: '11111111-1111-4111-8111-111111111111', status: 'approved' };
        return null;
      },
    },
  };
  return { ...deps, internalCalls };
}

test('SCH-10 menyimpan pola dan sesi dalam satu transaksi lalu menerbitkan kedua event', async () => {
  const deps = depsFor();
  const result = await service.confirmSchedule(deps, {
    tenantId, contractId, input: { timezone: 'Asia/Jakarta' }, userId: '99999999-9999-4999-8999-999999999999',
  });
  assert.equal(result.status, 'active');
  assert.equal(result.sessions.length, 2);
  assert.equal(deps.queries.filter((query) => query.sql.startsWith('INSERT INTO schedule_patterns')).length, 1);
  assert.equal(deps.queries.filter((query) => query.sql.startsWith('INSERT INTO sessions')).length, 2);
  assert.equal(deps.queries.filter((query) => query.sql.startsWith('INSERT INTO session_students')).length, 2);
  assert.equal(deps.queries.filter((query) => query.sql.startsWith('INSERT INTO outbox_events')).length, 2);
  assert.ok(deps.queries.some((query) => query.sql.startsWith('UPDATE contract_snapshots')));
});

test('SCH-10 menerbitkan first_session_at sebagai string walau database mengembalikan Date', async () => {
  const deps = depsFor();
  const query = deps.client.query.bind(deps.client);
  deps.client.query = async (sql, params) => {
    const result = await query(sql, params);
    if (sql.trim().startsWith('INSERT INTO sessions')) result.rows[0].starts_at = new Date(result.rows[0].starts_at);
    return result;
  };
  const result = await service.confirmSchedule(deps, {
    tenantId, contractId, input: {}, userId: '99999999-9999-4999-8999-999999999999',
  });
  assert.equal(result.status, 'active');
});

test('SCH-10 menolak pola yang bentrok sebelum menulis sesi', async () => {
  const deps = depsFor({ conflicts: [{
    id: '99999999-9999-4999-8999-999999999999', branch_id: branchId, room_id: roomId,
    tutor_id: tutorId, starts_at: '2026-12-21T03:00:00.000Z', ends_at: '2026-12-21T04:30:00.000Z', student_ids: [studentId],
  }] });
  await assert.rejects(service.confirmSchedule(deps, {
    tenantId, contractId, input: {}, userId: '99999999-9999-4999-8999-999999999999',
  }), (error) => error.code === 'SCHEDULE_CONFLICT');
  assert.equal(deps.queries.some((query) => query.sql.startsWith('INSERT INTO sessions')), false);
});

test('SCH-10 bersifat idempoten untuk kontrak aktif yang sudah memiliki sesi', async () => {
  const existing = [{ id: 'session-existing', starts_at: '2026-12-21T03:00:00.000Z', ends_at: '2026-12-21T04:30:00.000Z', status: 'scheduled' }];
  const deps = depsFor({ snapshot: { contract_id: contractId, status: 'active' }, sessions: existing,
    sourceContract: { ...contract, status: 'active' } });
  const result = await service.confirmSchedule(deps, {
    tenantId, contractId, input: {}, userId: '99999999-9999-4999-8999-999999999999',
  });
  assert.deepEqual(result.sessions, existing);
  assert.equal(result.idempotent, true);
  assert.equal(deps.queries.some((query) => query.sql.startsWith('INSERT INTO outbox_events')), false);
});

test('SCH-10 memverifikasi kepemilikan bila pemanggil adalah tentor', async () => {
  const deps = depsFor();
  await assert.rejects(service.confirmSchedule(deps, {
    tenantId, contractId, input: {}, isTutor: true, userId: '99999999-9999-4999-8999-999999999999',
  }), (error) => error.code === 'FORBIDDEN');
  assert.equal(deps.queries.some((query) => query.sql.startsWith('INSERT INTO sessions')), false);
});

test('skema konfirmasi jadwal memvalidasi pola, tanggal, dan hari libur', () => {
  assert.equal(confirmScheduleBodySchema.safeParse({ schedule: [{ weekday: 1, start_time: '10:00', end_time: '10:00:00' }] }).success, false);
  assert.equal(confirmScheduleBodySchema.safeParse({ start_date: '2026-99-99' }).success, false);
  assert.equal(confirmScheduleBodySchema.safeParse({ holidays: ['2026-12-25'] }).success, true);
});
