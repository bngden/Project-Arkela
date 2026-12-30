'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EVENTS } = require('@arkela/contracts');
const repo = require('../src/modules/monitor/monitor.repository');
const service = require('../src/modules/monitor/monitor.service');
const schemas = require('../src/modules/monitor/monitor.schemas');

const tenantId = '11111111-1111-4111-8111-111111111111';
const sessionId = '22222222-2222-4222-8222-222222222222';
const branchId = '33333333-3333-4333-8333-333333333333';
const tutorId = '44444444-4444-4444-8444-444444444444';
const adminId = '55555555-5555-4555-8555-555555555555';
const studentId = '66666666-6666-4666-8666-666666666666';

function patchRepo(overrides) {
  const originals = {};
  for (const [name, fn] of Object.entries(overrides)) { originals[name] = repo[name]; repo[name] = fn; }
  return () => { for (const [name, fn] of Object.entries(originals)) repo[name] = fn; };
}

function makeDeps(overrides = {}) {
  const events = [];
  return {
    events,
    db: { withTenant: async (_tenant, fn) => fn({ query: async () => ({ rows: [] }) }) },
    enqueueEvent: async (_client, event) => events.push(event),
    storage: { createSignedUrl: (key, ttl) => `signed:${key}:${ttl}` },
    ...overrides,
  };
}

test('ATT-05 menerapkan tanggal default, batas cabang, dan cursor', async () => {
  let params;
    const restore = patchRepo({ listMonitor: async (_client, filters) => { params = filters; return [
      { session_id: sessionId, starts_at: new Date('2026-12-17T02:00:00Z') },
      { session_id: '77777777-7777-4777-8777-777777777777', starts_at: new Date('2026-12-17T01:00:00Z') },
    ]; } });
  try {
    const result = await service.listMonitor(makeDeps(), {
      tenantId, filters: { limit: 1, branch_id: branchId }, branchIds: [branchId],
    });
    assert.equal(result.date, service.localDate());
    assert.deepEqual(params.branchIds, [branchId]);
    assert.equal(params.branchId, branchId);
    assert.ok(result.next_cursor);
    await assert.rejects(service.listMonitor(makeDeps(), {
      tenantId, filters: { limit: 20, branch_id: '77777777-7777-4777-8777-777777777777' }, branchIds: [branchId],
    }), (err) => err.code === 'FORBIDDEN');
  } finally { restore(); }
});

test('ATT-06 memeriksa cabang dan membuat signed URL selfie selama 15 menit', async () => {
  const calls = [];
  const restore = patchRepo({
    getAttendanceDetail: async () => ({ session_id: sessionId, branch_id: branchId, student_ids: [studentId] }),
    listAttendanceRows: async () => [{ id: 'attendance-1', type: 'check_in', selfie_key: `tenants/${tenantId}/attendance/${sessionId}/selfie.jpg` }],
    listReportEvaluations: async () => ({ report: null, students: [] }),
  });
  try {
    const deps = makeDeps({ storage: { createSignedUrl: (key, ttl) => { calls.push([key, ttl]); return 'https://storage/signed'; } } });
    const detail = await service.getDetail(deps, { tenantId, sessionId, branchIds: [branchId] });
    assert.equal(detail.attendances[0].selfie_url, 'https://storage/signed');
    assert.deepEqual(calls, [[`tenants/${tenantId}/attendance/${sessionId}/selfie.jpg`, 900]]);
    assert.equal('selfie_key' in detail.attendances[0], false);
    await assert.rejects(service.getDetail(deps, { tenantId, sessionId, branchIds: [] }), (err) => err.code === 'FORBIDDEN');
  } finally { restore(); }
});

test('ATT-07 menolak anomali dan menerbitkan attendance.disputed dengan audit', async () => {
  let inserted;
  let updated;
  const restore = patchRepo({
    findReviewContext: async () => ({ session_id: sessionId, tenant_id: tenantId, contract_id: '77777777-7777-4777-8777-777777777777',
      branch_id: branchId, tutor_id: tutorId, status: 'reported', student_ids: [studentId], attendance_id: 'attendance-1', anomaly_flags: ['OUT_OF_RADIUS'] }),
    updateRunStatus: async (_client, _id, from, to) => { updated = [from, to]; return {}; },
    insertAnomalyReview: async (_client, values) => { inserted = values; return values; },
  });
  try {
    const deps = makeDeps();
    const result = await service.reviewAnomaly(deps, {
      tenantId, sessionId, reviewerId: adminId, branchIds: [branchId], body: { decision: 'rejected', note: 'Koordinat tidak sesuai.' },
    });
    assert.deepEqual(updated, ['reported', 'disputed']);
    assert.equal(inserted.decision, 'rejected');
    assert.equal(deps.events[0].type, EVENTS.ATTENDANCE_DISPUTED);
    assert.equal(deps.events[0].data.reason, 'Koordinat tidak sesuai.');
    assert.equal(result.status, 'disputed');
  } finally { restore(); }
});

test('ATT-07 menyetujui disputed dan menerbitkan attendance.resolved', async () => {
  const restore = patchRepo({
    findReviewContext: async () => ({ session_id: sessionId, tenant_id: tenantId, contract_id: '77777777-7777-4777-8777-777777777777',
      branch_id: branchId, tutor_id: tutorId, status: 'disputed', student_ids: [studentId], attendance_id: 'attendance-1', anomaly_flags: ['OUT_OF_RADIUS'] }),
    updateRunStatus: async () => ({}), insertAnomalyReview: async (_client, value) => value,
  });
  try {
    const deps = makeDeps();
    await service.reviewAnomaly(deps, { tenantId, sessionId, reviewerId: adminId, branchIds: [branchId], body: { decision: 'approved' } });
    assert.equal(deps.events[0].type, EVENTS.ATTENDANCE_RESOLVED);
    assert.equal(deps.events[0].data.decision, 'approved');
  } finally { restore(); }
});

test('schema ATT-07 mewajibkan alasan penolakan dan ATT-08 membatasi filter skor', () => {
  assert.equal(schemas.reviewSchema.safeParse({ decision: 'rejected' }).success, false);
  assert.equal(schemas.reviewSchema.safeParse({ decision: 'rejected', note: 'Alasan penolakan.' }).success, true);
  assert.equal(schemas.reportsQuerySchema.safeParse({ score_below: '3', limit: '25' }).success, true);
  assert.equal(schemas.reportsQuerySchema.safeParse({ score_below: '1' }).success, false);
});

test('ATT-08 memfilter skor di bawah 3, cakupan cabang, dan paginasi', async () => {
  let filters;
  const restore = patchRepo({ listReportReviews: async (_client, value) => {
    filters = value;
    return [
      { session_id: sessionId, branch_id: branchId, starts_at: new Date('2026-12-16T10:00:00Z'),
        student_id: studentId, photo_keys: [`tenants/${tenantId}/reports/a.jpg`] },
      { session_id: '77777777-7777-4777-8777-777777777777', branch_id: branchId,
        starts_at: new Date('2026-12-16T09:00:00Z'), student_id: '88888888-8888-4888-8888-888888888888', photo_keys: [] },
    ];
  } });
  try {
    const result = await service.listReports(makeDeps(), {
      tenantId, filters: { limit: 1, score_below: 3, from: '2026-12-01', to: '2026-12-31' }, branchIds: [branchId],
    });
    assert.equal(filters.scoreBelow, 3);
    assert.deepEqual(filters.branchIds, [branchId]);
    assert.equal(result.items[0].photo_urls[0], `signed:tenants/${tenantId}/reports/a.jpg:900`);
  } finally { restore(); }
});

test('ATT-07 memberi tipe eksplisit pada status tinjauan yang dipakai dua kali', async () => {
  const { updateRunStatus } = require('../src/modules/monitor/monitor.repository');
  let sql;
  await updateRunStatus({ query: async (text) => { sql = text; return { rows: [] }; } }, 'id', 'reported', 'disputed');
  assert.match(sql, /status = \$3::text,/);
  assert.match(sql, /WHEN \$3::text = 'reported'/);
});
