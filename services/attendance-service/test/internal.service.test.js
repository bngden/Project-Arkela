'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const repo = require('../src/modules/internal/internal.repository');
const service = require('../src/modules/internal/internal.service');

const tenantId = '11111111-1111-4111-8111-111111111111';

test('ATT-10 mengembalikan statistik per cabang/tentor dan total periode', async () => {
  let query;
  const original = repo.getAttendanceStats;
  repo.getAttendanceStats = async (_client, filters) => {
    query = filters;
    return [
      { branch_id: '22222222-2222-4222-8222-222222222222', tutor_id: '33333333-3333-4333-8333-333333333333', total_sessions: 3, checked_in_sessions: 3, checked_out_sessions: 2, reported_sessions: 2, anomalous_sessions: 1 },
      { branch_id: '44444444-4444-4444-8444-444444444444', tutor_id: '55555555-5555-4555-8555-555555555555', total_sessions: 2, checked_in_sessions: 1, checked_out_sessions: 1, reported_sessions: 1, anomalous_sessions: 0 },
    ];
  };
  try {
    const result = await service.getAttendanceStats({ db: { withTenant: async (_tenant, fn) => fn({}) } }, {
      tenantId, filters: { from: '2026-12-01', to: '2026-12-31', branch_id: '22222222-2222-4222-8222-222222222222' },
    });
    assert.deepEqual(query, { from: '2026-12-01', to: '2026-12-31', branch_id: '22222222-2222-4222-8222-222222222222' });
    assert.equal(result.items.length, 2);
    assert.equal(result.totals.total_sessions, 5);
    assert.equal(result.totals.anomalous_sessions, 1);
  } finally { repo.getAttendanceStats = original; }
});
