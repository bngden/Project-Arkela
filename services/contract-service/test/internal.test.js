'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/modules/internal/internal.service');
const { contractParamsSchema, leadStatsQuerySchema } = require('../src/modules/internal/internal.schemas');

const ids = {
  tenant: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  contract: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  branch: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  student: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  subject: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
};

test('CRM-12 mengembalikan snapshot kontrak, siswa, mapel, riwayat, dan evaluasi', async () => {
  const queries = [];
  const client = {
    async query(sql) {
      queries.push(sql);
      if (sql.startsWith('SELECT *, to_char(start_date')) return { rows: [{ id: ids.contract, branch_id: ids.branch, quota_total: 8, status: 'active' }] };
      if (sql.startsWith('SELECT student_id')) return { rows: [{ student_id: ids.student }] };
      if (sql.startsWith('SELECT subject_id')) return { rows: [{ subject_id: ids.subject }] };
      if (sql.startsWith('SELECT * FROM contract_status_histories')) return { rows: [{ from_status: 'tentative', to_status: 'active' }] };
      if (sql.startsWith('SELECT * FROM trial_evaluations')) return { rows: [{ initial_ability: 4 }] };
      return { rows: [] };
    },
  };
  const result = await service.getContract({ db: { withTenant: (_tenantId, fn) => fn(client) } }, {
    tenantId: ids.tenant, id: ids.contract,
  });

  assert.equal(result.quota_total, 8);
  assert.deepEqual(result.student_ids, [ids.student]);
  assert.deepEqual(result.subject_ids, [ids.subject]);
  assert.equal(result.status_history[0].to_status, 'active');
  assert.equal(result.trial_evaluation.initial_ability, 4);
  assert.equal(queries.length, 5);
});

test('CRM-12 mengembalikan not found bila kontrak tidak ada', async () => {
  const deps = { db: { withTenant: (_tenantId, fn) => fn({ query: async () => ({ rows: [] }) }) } };
  await assert.rejects(service.getContract(deps, { tenantId: ids.tenant, id: ids.contract }), (error) => error.code === 'NOT_FOUND');
});

test('CRM-13 menghitung konversi per sumber dalam filter periode dan cabang', async () => {
  const queries = [];
  const client = { query: async (sql, params) => {
    queries.push({ sql, params });
    return { rows: [{ month: '2026-12', source: 'referral', lead_count: 10, trial_count: 4, converted_count: 2 }] };
  } };
  const filters = { start_date: '2026-12-01', end_date: '2026-12-31', branch_id: ids.branch };
  const result = await service.getLeadStats({ db: { withTenant: (_tenantId, fn) => fn(client) } }, {
    tenantId: ids.tenant, filters,
  });

  assert.deepEqual(queries[0].params, [filters.start_date, filters.end_date, ids.branch]);
  assert.match(queries[0].sql, /GROUP BY date_trunc\('month', l\.created_at\), l\.source/);
  assert.deepEqual(result.totals, { leads: 10, trials: 4, converted: 2 });
  assert.equal(result.items[0].month, '2026-12');
  assert.equal(result.items[0].conversion_rate, 0.2);
});

test('skema CRM-12 dan CRM-13 menolak id, tanggal, dan rentang yang tidak valid', () => {
  assert.equal(contractParamsSchema.safeParse({ id: 'invalid' }).success, false);
  assert.equal(leadStatsQuerySchema.safeParse({ start_date: '2026-12-31', end_date: '2026-12-01' }).success, false);
  assert.equal(leadStatsQuerySchema.safeParse({ start_date: 'not-a-date', end_date: '2026-12-31' }).success, false);
});
