'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const repo = require('../src/modules/sessions/sessions.repository');
const service = require('../src/modules/sessions/sessions.service');
const schemas = require('../src/modules/sessions/sessions.schemas');
const { uuidv7 } = require('@arkela/common');
const { ROLES } = require('@arkela/contracts');

const tenantId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const branchId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const contractId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const tutorId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const userId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const studentId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

function fixture({ status = 'scheduled', start = new Date(Date.now() + 8 * 3600000), overrides = {} } = {}) {
  const session = {
    id: uuidv7(), tenant_id: tenantId, branch_id: branchId, contract_id: contractId,
    schedule_pattern_id: null, tutor_id: tutorId, room_id: null, mode: 'online',
    starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 3600000).toISOString(),
    status, family_id: '11111111-1111-4111-8111-111111111111', student_ids: [studentId],
    reference_point: null, meeting_url: 'https://example.test', ...overrides,
  };
  const calls = [];
  const restore = {};
  const replace = (name, implementation) => {
    restore[name] = repo[name];
    repo[name] = implementation;
  };
  replace('findSession', async (_client, id) => id === session.id ? { ...session } : null);
  replace('listStatusHistory', async () => []);
  replace('updateSessionStatus', async (_client, id, next, reason) => ({ ...session, id, status: next, cancel_reason: reason }));
  replace('insertStatusHistory', async (_client, values) => { calls.push(['history', values]); return values; });
  replace('insertReplacementSession', async (_client, values) => ({ ...values, status: 'scheduled' }));
  replace('insertSessionStudents', async (_client, ...args) => { calls.push(['students', ...args]); });
  replace('getSessionStudentIds', async () => [studentId]);
  replace('listPotentialConflicts', async () => []);
  replace('findPendingRequest', async () => null);
  replace('insertRescheduleRequest', async (_client, values) => ({ ...values, status: 'pending' }));
  replace('findRescheduleRequest', async () => null);
  replace('decideRescheduleRequest', async (_client, id, input) => ({ id, status: input.decision }));

  const client = { async query(sql, params) { calls.push(['query', sql, params]); return { rows: [] }; } };
  const deps = {
    calls,
    db: { withTenant: async (id, callback) => { assert.equal(id, tenantId); return callback(client); } },
    internal: {
      async get(target, path) {
        calls.push(['internal', target, path]);
        if (path.startsWith('/internal/tutors/by-user/')) return { id: tutorId, user_id: userId };
        if (path.startsWith('/internal/families/by-parent-user/')) return { family_id: session.family_id };
        if (path.startsWith('/internal/tutors/eligible')) return { items: [{ id: '99999999-9999-4999-8999-999999999999' }] };
        if (path.startsWith('/internal/tutors/')) return { id: path.split('/').pop(), status: 'approved' };
        if (target === 'contract') return { id: contractId, subject_ids: [] };
        return null;
      },
    },
  };
  return {
    deps, session, calls,
    cleanup() { for (const [name, implementation] of Object.entries(restore)) repo[name] = implementation; },
  };
}

test('SCH-11/12 query schemas reject invalid ranges and timezone names', () => {
  assert.equal(schemas.sessionsQuerySchema.safeParse({ from: '2026-12-20T10:00:00Z' }).success, false);
  assert.equal(schemas.sessionsQuerySchema.safeParse({ timezone: 'not/a-zone' }).success, false);
  assert.equal(schemas.sessionsQuerySchema.safeParse({ date: '2026-12-20', limit: '25' }).success, true);
});

test('SCH-11 applies branch restrictions and paginates the calendar result', async () => {
  const f = fixture();
  const original = repo.listSessions;
  let queryInput;
  repo.listSessions = async (_client, input) => { queryInput = input; return [f.session, { ...f.session, id: uuidv7() }]; };
  try {
    const result = await service.listCalendarSessions(f.deps, {
      tenantId, filters: { limit: 1, timezone: 'Asia/Jakarta', branch_id: branchId }, branchIds: [branchId],
    });
    assert.equal(result.items.length, 1);
    assert.ok(result.next_cursor);
    assert.deepEqual(queryInput.branch_ids, [branchId]);
    assert.equal(queryInput.limit, 2);
    await assert.rejects(service.listCalendarSessions(f.deps, {
      tenantId, filters: { limit: 10, branch_id: '99999999-9999-4999-8999-999999999999' }, branchIds: [branchId],
    }), (error) => error.code === 'FORBIDDEN');
  } finally { repo.listSessions = original; f.cleanup(); }
});

test('SCH-12 resolves the logged-in tutor and defaults the query to their local today', async () => {
  const f = fixture();
  const original = repo.listSessions;
  let queryInput;
  repo.listSessions = async (_client, input) => { queryInput = input; return []; };
  try {
    const result = await service.listTutorSessions(f.deps, {
      tenantId, userId, filters: { limit: 20, timezone: 'Asia/Jakarta' },
    });
    assert.deepEqual(result, { items: [], next_cursor: null });
    assert.equal(queryInput.tutor_id, tutorId);
    assert.match(queryInput.date, /^\d{4}-\d{2}-\d{2}$/);
  } finally { repo.listSessions = original; f.cleanup(); }
});

test('SCH-13 only returns details to the assigned tutor', async () => {
  const f = fixture();
  try {
    const result = await service.getSessionDetail(f.deps, {
      tenantId, sessionId: f.session.id, actor: { userId, roles: [ROLES.TUTOR] }, branchIds: null,
    });
    assert.equal(result.id, f.session.id);
    assert.ok(Array.isArray(result.status_history));
    f.deps.internal.get = async () => ({ id: '99999999-9999-4999-8999-999999999999', user_id: userId });
    await assert.rejects(service.getSessionDetail(f.deps, {
      tenantId, sessionId: f.session.id, actor: { userId, roles: [ROLES.TUTOR] }, branchIds: null,
    }), (error) => error.code === 'FORBIDDEN');
  } finally { f.cleanup(); }
});

test('SCH-14 atomically replaces a session, records history, and writes an outbox event', async () => {
  const f = fixture();
  try {
    const result = await service.rescheduleSession(f.deps, {
      tenantId, sessionId: f.session.id,
      input: { proposed_starts_at: new Date(Date.now() + 2 * 86400000).toISOString(), reason: 'Permintaan cabang' },
      changedBy: userId, branchIds: [branchId], requestId: 'req-1',
    });
    assert.equal(result.rescheduled_from_id, f.session.id);
    assert.equal(f.calls.filter(([kind]) => kind === 'history').length, 2);
    assert.ok(f.calls.some(([kind, sql]) => kind === 'query' && sql.includes('INSERT INTO outbox_events')));
  } finally { f.cleanup(); }
});

test('SCH-14 rejects a conflicting replacement before making changes', async () => {
  const f = fixture();
  const original = repo.listPotentialConflicts;
  repo.listPotentialConflicts = async () => [{
    id: uuidv7(), branch_id: branchId, room_id: null, tutor_id: tutorId,
    starts_at: new Date(Date.now() + 2 * 86400000).toISOString(),
    ends_at: new Date(Date.now() + 2 * 86400000 + 3600000).toISOString(), student_ids: [],
  }];
  try {
    await assert.rejects(service.rescheduleSession(f.deps, {
      tenantId, sessionId: f.session.id,
      input: { proposed_starts_at: new Date(Date.now() + 2 * 86400000).toISOString(), reason: 'Pindah' },
      changedBy: userId, branchIds: [branchId],
    }), (error) => error.code === 'SCHEDULE_CONFLICT');
    assert.equal(f.calls.filter(([kind]) => kind === 'history').length, 0);
  } finally { repo.listPotentialConflicts = original; f.cleanup(); }
});

test('SCH-15 verifies substitute eligibility and emits the reschedule event', async () => {
  const f = fixture();
  const nextTutorId = '99999999-9999-4999-8999-999999999999';
  try {
    const result = await service.substituteSession(f.deps, {
      tenantId, sessionId: f.session.id, input: { tutor_id: nextTutorId },
      changedBy: userId, branchIds: [branchId], requestId: 'req-sub',
    });
    assert.equal(result.tutor_id, nextTutorId);
    assert.equal(result.is_substitution, true);
    assert.ok(f.calls.some(([kind, sql]) => kind === 'query' && sql.includes('INSERT INTO outbox_events')));
  } finally { f.cleanup(); }
});

test('SCH-16 cancels eligible sessions with history and a domain event', async () => {
  const f = fixture();
  try {
    const result = await service.cancelSession(f.deps, {
      tenantId, sessionId: f.session.id, reason: 'Cabang tutup', changedBy: userId,
      branchIds: [branchId], requestId: 'req-cancel',
    });
    assert.equal(result.status, 'cancelled');
    assert.equal(f.calls.filter(([kind]) => kind === 'history').length, 1);
    assert.ok(f.calls.some(([kind, sql]) => kind === 'query' && sql.includes('INSERT INTO outbox_events')));
  } finally { f.cleanup(); }
});

test('SCH-17 checks requester ownership and minimum notice before creating a request', async () => {
  const f = fixture();
  try {
    const result = await service.createRescheduleRequest(f.deps, {
      tenantId, input: { session_id: f.session.id, type: 'reschedule', proposed_starts_at: new Date(Date.now() + 3 * 86400000).toISOString(), reason: 'Bentrok' },
      userId, role: ROLES.TUTOR,
    });
    assert.equal(result.status, 'pending');
    assert.equal(f.calls.filter(([kind]) => kind === 'internal').length, 1);
    const shortNotice = fixture({ start: new Date(Date.now() + 60 * 60 * 1000) });
    try {
      await assert.rejects(service.createRescheduleRequest(shortNotice.deps, {
        tenantId, input: { session_id: shortNotice.session.id, type: 'leave', reason: 'Izin' }, userId, role: ROLES.TUTOR,
      }), (error) => error.code === 'BAD_REQUEST');
    } finally { shortNotice.cleanup(); }
  } finally { f.cleanup(); }
});

test('SCH-18 approves an owned reschedule request, replaces the session, and updates the request', async () => {
  const f = fixture();
  const requestId = uuidv7();
  const proposed = new Date(Date.now() + 3 * 86400000).toISOString();
  const originalFindRequest = repo.findRescheduleRequest;
  repo.findRescheduleRequest = async () => ({ id: requestId, session_id: f.session.id, type: 'reschedule', status: 'pending', proposed_starts_at: proposed, reason: 'Permintaan tutor' });
  try {
    const result = await service.decideRescheduleRequest(f.deps, {
      tenantId, id: requestId, decision: 'approved', decidedBy: userId, branchIds: [branchId], requestId: 'req-decision',
    });
    assert.equal(result.session.rescheduled_from_id, f.session.id);
    assert.equal(result.request.status, 'approved');
    assert.ok(f.calls.some(([kind, sql]) => kind === 'query' && sql.includes('INSERT INTO outbox_events')));
  } finally { repo.findRescheduleRequest = originalFindRequest; f.cleanup(); }
});

test('SCH-14 hanya mengunci tabel sessions karena contract_snapshots ada di sisi LEFT JOIN', async () => {
  const { findSession } = require('../src/modules/sessions/sessions.repository');
  let sql;
  await findSession({ query: async (text) => { sql = text; return { rows: [] }; } }, 'id', { forUpdate: true });
  assert.match(sql, /FOR UPDATE OF s$/);
});

test('SCH-14 memberi tipe eksplisit pada status yang dipakai dua kali', async () => {
  const { updateSessionStatus } = require('../src/modules/sessions/sessions.repository');
  let sql;
  await updateSessionStatus({ query: async (text) => { sql = text; return { rows: [] }; } }, 'id', 'cancelled', 'uji');
  assert.match(sql, /status = \$2::text,/);
  assert.match(sql, /WHEN \$2::text = 'cancelled'/);
});

test('SCH-11 membatasi kalender orang tua dan siswa ke miliknya sendiri', async () => {
  const f = fixture();
  const original = repo.listSessions;
  const seen = [];
  repo.listSessions = async (_client, filters) => { seen.push(filters); return []; };
  f.deps.internal.get = async (_target, path) => path.startsWith('/internal/students/by-user/')
    ? { student_ids: [studentId] } : { family_id: f.session.family_id };
  try {
    for (const role of [ROLES.PARENT, ROLES.STUDENT]) {
      await service.listCalendarSessions(f.deps, {
        tenantId, filters: { limit: 20, timezone: 'Asia/Jakarta' }, branchIds: [], actor: { userId, roles: [role] },
      });
    }
    assert.deepEqual(seen[0].family_ids, [f.session.family_id]);
    assert.equal(seen[0].branch_ids, null);
    assert.deepEqual(seen[1].student_ids, [studentId]);
    await service.listCalendarSessions(f.deps, {
      tenantId, filters: { limit: 20, timezone: 'Asia/Jakarta' }, branchIds: [branchId], actor: { userId, roles: [ROLES.ADMIN] },
    });
    assert.deepEqual(seen[2].branch_ids, [branchId]);
    assert.equal(seen[2].family_ids, undefined);
  } finally {
    repo.listSessions = original;
    f.cleanup();
  }
});

test('daftar pengajuan: kantor dibatasi cabang, tentor/orang tua hanya miliknya', async () => {
  const f = fixture();
  const original = repo.listRescheduleRequests;
  const seen = [];
  repo.listRescheduleRequests = async (_client, filters) => { seen.push(filters); return []; };
  try {
    for (const role of [ROLES.ADMIN, ROLES.PARENT]) {
      await service.listRescheduleRequests(f.deps, { tenantId, filters: { limit: 50 }, actor: { userId, roles: [role] }, branchIds: [branchId] });
    }
    assert.equal(seen[0].requestedBy, null);
    assert.deepEqual(seen[0].branchIds, [branchId]);
    assert.equal(seen[1].requestedBy, userId);
    assert.equal(seen[1].branchIds, null);
  } finally {
    repo.listRescheduleRequests = original;
    f.cleanup();
  }
});
