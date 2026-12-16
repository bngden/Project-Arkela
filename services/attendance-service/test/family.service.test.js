'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ROLES } = require('@arkela/contracts');
const repo = require('../src/modules/family/family.repository');
const service = require('../src/modules/family/family.service');

const tenantId = '11111111-1111-4111-8111-111111111111';
const userId = '22222222-2222-4222-8222-222222222222';
const studentId = '33333333-3333-4333-8333-333333333333';
const sessionId = '44444444-4444-4444-8444-444444444444';

function patchRepo(fn) {
  const original = repo.listFamilyReports;
  repo.listFamilyReports = fn;
  return () => { repo.listFamilyReports = original; };
}

test('ATT-09 membatasi laporan pada siswa hasil pemetaan, menandatangani foto, dan memaginasi', async () => {
  let query;
  const restore = patchRepo(async (_client, filters) => {
    query = filters;
    return [
      { session_id: sessionId, student_id: studentId, submitted_at: new Date('2026-12-16T08:00:00Z'),
        photo_keys: [`tenants/${tenantId}/reports/report.jpg`], understanding_score: 4 },
      { session_id: '77777777-7777-4777-8777-777777777777', student_id: studentId,
        submitted_at: new Date('2026-12-15T08:00:00Z'), photo_keys: [] },
    ];
  });
  try {
    const result = await service.listReports({
      db: { withTenant: async (_tenant, fn) => fn({}) },
      internal: { get: async () => ({ family_ids: ['55555555-5555-4555-8555-555555555555'], student_ids: [studentId] }) },
      storage: { createSignedUrl: (key, ttl) => `signed:${key}:${ttl}` },
    }, {
      tenantId, userId, roles: [ROLES.PARENT], filters: { limit: 1, from: '2026-12-01', to: '2026-12-31' },
    });
    assert.deepEqual(query.studentIds, [studentId]);
    assert.equal(result.items[0].photo_urls[0], `signed:tenants/${tenantId}/reports/report.jpg:900`);
    assert.ok(result.next_cursor);
    assert.equal('photo_keys' in result.items[0], false);
  } finally { restore(); }
});

test('ATT-09 fail-closed saat pemetaan akun keluarga atau siswa belum tersedia', async () => {
  const noMapping = { db: { withTenant: async () => { throw new Error('kueri tidak boleh dijalankan'); } }, internal: { get: async () => { const error = new Error('route not found'); error.code = 'ROUTE_NOT_FOUND'; throw error; } } };
  await assert.rejects(service.listReports(noMapping, {
    tenantId, userId, roles: [ROLES.PARENT], filters: { limit: 20 },
  }), (err) => err.code === 'FORBIDDEN');
  await assert.rejects(service.listReports(noMapping, {
    tenantId, userId, roles: [ROLES.STUDENT], filters: { limit: 20 },
  }), (err) => err.code === 'FORBIDDEN');
});

test('ATT-09 tidak mengambil daftar seluruh siswa bila pemetaan keluarga tidak menyertakan anak', async () => {
  const deps = { internal: { get: async () => ({ family_ids: ['55555555-5555-4555-8555-555555555555'] }) } };
  await assert.rejects(service.resolveStudentIds(deps, {
    userId, roles: [ROLES.PARENT], tenantId,
  }), (err) => err.code === 'FORBIDDEN');
});
