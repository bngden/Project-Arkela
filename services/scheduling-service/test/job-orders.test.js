'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/modules/job-orders/job-orders.service');
const { listQuerySchema, jobOrderParamsSchema } = require('../src/modules/job-orders/job-orders.schemas');

const tenantId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const contractId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const branchId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const subjectId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const tutorA = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const tutorB = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const orderId = '99999999-9999-4999-8999-999999999999';

function depsFor({ contract, eligible = [], jobOrder = null, listRows = [], applications = [], workloads = [] } = {}) {
  const queries = [];
  const client = {
    queries,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      queries.push({ sql: normalized, params });
      if (normalized.startsWith('SELECT * FROM job_orders WHERE contract_id')) return { rows: jobOrder ? [jobOrder] : [] };
      if (normalized.startsWith('INSERT INTO job_order_sequences')) return { rows: [{ last_number: 2001 }] };
      if (normalized.startsWith('INSERT INTO job_orders')) return { rows: [{ id: orderId, contract_id: params[2], code: params[4], ...params }] };
      if (normalized.startsWith('INSERT INTO outbox_events')) return { rows: [] };
      if (normalized.startsWith('SELECT j.*, COUNT(a.id)')) return { rows: listRows };
      if (normalized.startsWith('SELECT * FROM job_orders WHERE id')) return { rows: jobOrder ? [jobOrder] : [] };
      if (normalized.startsWith('SELECT a.id')) return { rows: applications };
      if (normalized.startsWith('SELECT tutor_id, COUNT(*)')) return { rows: workloads };
      return { rows: [] };
    },
  };
  const calls = [];
  return {
    calls, client,
    db: { withTenant: (id, fn) => { calls.push({ tenant: id }); return fn(client); } },
    internal: {
      async get(target, path, opts) {
        calls.push({ target, path, opts });
        if (path.startsWith('/internal/contracts/')) return contract;
        if (path.startsWith('/internal/tutors/eligible')) return eligible;
        if (path.startsWith('/internal/tutors/')) {
          return path.includes(tutorA)
            ? { id: tutorA, rating: 4.5, domicile_point: { lat: -6.2, lng: 106.8 } }
            : { id: tutorB, rating: 4.9, domicile_point: { lat: -6.3, lng: 106.9 } };
        }
        return null;
      },
    },
  };
}

const openContract = {
  id: contractId, status: 'open', branch_id: branchId, subject_ids: [subjectId],
  student_ids: ['12121212-1212-4121-8121-121212121212'], mode: 'home_visit',
  session_duration_min: 90, tutor_fee_per_session: 125000, schedule_preference: 'Selasa sore',
};

test('SCH-01 mempublikasikan kontrak open, mengambil tutor layak, dan menerbitkan event dalam transaksi tenant', async () => {
  const deps = depsFor({ contract: openContract, eligible: [{ id: tutorA }, { id: tutorB }] });
  const result = await service.publishJobOrder(deps, { tenantId, contractId, createdBy: tutorA, requestId: 'req-1' });
  assert.equal(result.id, orderId);
  assert.ok(deps.calls.some((call) => call.target === 'contract' && call.path === `/internal/contracts/${contractId}`));
  assert.ok(deps.calls.some((call) => call.target === 'masterdata' && call.path.startsWith('/internal/tutors/eligible?')));
  assert.ok(deps.client.queries.some((query) => query.sql.startsWith('INSERT INTO outbox_events')));
  const insert = deps.client.queries.find((query) => query.sql.startsWith('INSERT INTO job_orders'));
  assert.deepEqual(insert.params[17], [tutorA, tutorB]);
  assert.equal(deps.calls.find((call) => call.tenant)?.tenant, tenantId);
});

test('SCH-01 menolak kontrak yang tidak berstatus open dan tidak membuat tiket', async () => {
  const deps = depsFor({ contract: { ...openContract, status: 'active' } });
  await assert.rejects(service.publishJobOrder(deps, { tenantId, contractId }), (error) => error.code === 'INVALID_STATE_TRANSITION');
  assert.equal(deps.client.queries.length, 0);
});

test('SCH-01 menolak kontrak di luar cakupan cabang admin', async () => {
  const deps = depsFor({ contract: openContract });
  await assert.rejects(service.publishJobOrder(deps, {
    tenantId, contractId, branchIds: ['88888888-8888-4888-8888-888888888888'],
  }), (error) => error.code === 'FORBIDDEN');
  assert.equal(deps.client.queries.length, 0);
});

test('SCH-02 mendukung cursor, status, dan daftar cabang yang dibatasi', async () => {
  const row = { id: orderId, created_at: '2026-12-15T00:00:00.000Z', applicant_count: 2 };
  const deps = depsFor({ listRows: [row] });
  const result = await service.listJobOrders(deps, {
    tenantId, filters: { status: 'open', branch_id: branchId, limit: 20 }, branchIds: [branchId],
  });
  assert.deepEqual(result.items, [row]);
  assert.equal(result.next_cursor, null);
  assert.deepEqual(deps.client.queries[0].params, ['open', branchId, [branchId], null, null, 21]);
});

test('SCH-03 mengurutkan pelamar berdasarkan jarak, rating, lalu beban kerja', async () => {
  const order = { id: orderId, contract_id: contractId, code: 'C-2001' };
  const apps = [
    { id: 'app-a', tutor_id: tutorA, reference_point: { lat: -6.2, lng: 106.8 } },
    { id: 'app-b', tutor_id: tutorB, reference_point: { lat: -6.2, lng: 106.8 } },
  ];
  const deps = depsFor({ jobOrder: order, applications: apps, workloads: [{ tutor_id: tutorA, workload: 5 }, { tutor_id: tutorB, workload: 1 }] });
  const result = await service.listApplications(deps, { tenantId, jobOrderId: orderId });
  assert.equal(result.items[0].tutor_id, tutorA, 'distance outranks the better rating when it differs');
  assert.equal(result.items[0].workload_next_7_days, 5);
  assert.ok(result.items.every((item) => Number.isFinite(item.distance_km)));
});

test('SCH-04 menyusun teks siaran hanya dari data lowongan dan tidak membocorkan identitas siswa', async () => {
  const order = {
    id: orderId, code: 'C-2001', level_text: 'SMA', subjects_text: 'Matematika', district: 'Tebet',
    mode: 'home_visit', schedule_preference: 'Sabtu pagi', duration_min: 90, fee_display: 125000,
  };
  const deps = depsFor({ jobOrder: order });
  const result = await service.getBroadcastText(deps, { tenantId, jobOrderId: orderId });
  assert.match(result.broadcast_text, /Jenjang: SMA/);
  assert.match(result.broadcast_text, /Daftar: \/j\/C-2001/);
  assert.doesNotMatch(result.broadcast_text, /siswa|orang tua|alamat|telepon/i);
});

test('skema job-order memvalidasi UUID dan paginasi', () => {
  assert.equal(jobOrderParamsSchema.safeParse({ id: 'bad' }).success, false);
  assert.equal(listQuerySchema.safeParse({ limit: '101' }).success, false);
  assert.equal(listQuerySchema.safeParse({ limit: '10' }).success, true);
});
