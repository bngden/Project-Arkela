'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, userToken, serviceToken, TENANT_A, TENANT_B, BRANCH_1, SERVICE_SCOPES } = require('./helpers');

const svc = (scope) => ({ Authorization: `Bearer ${serviceToken(scope)}`, 'X-Tenant-Id': TENANT_A });
const BRANCH_ROW = { id: BRANCH_1, code: 'JKS', name: 'Cabang Utama', address: 'Jl. A', latitude: -6.2, longitude: 106.8, opening_hours: { 1: ['08:00', '21:00'] }, is_active: true };

function internalDb({ plan = { plan_code: 'starter', max_branches: 1, max_active_tutors: 20, max_active_students: 100 }, used = 1 } = {}) {
  return makeDb((sql) => {
    if (sql.includes('FROM tenants t JOIN plans')) return plan ? [plan] : [];
    if (sql.includes('count(*)')) return [{ n: used }];
    if (sql.includes('SELECT 1 FROM branches')) return [{ '?column?': 1 }];
    if (sql.includes('FROM settings')) return [{ branch_id: null, key: 'geofence_radius_m', value: 300 }];
    if (sql.includes('FROM branches')) return [BRANCH_ROW];
    return [];
  });
}

test('TNT-17: token layanan melihat semua cabang tenant (tanpa pembatasan bids)', async () => {
  const { app, db } = makeApp({ db: internalDb() });
  const res = await request(app).get('/internal/branches').set(svc());
  assert.equal(res.status, 200);
  assert.equal(res.body.data[0].code, 'JKS');
  const q = db.calls.find((c) => c.sql.includes('FROM branches'));
  assert.equal(q.params[0], TENANT_A);
  assert.equal(q.params[1], null);
});

test('TNT-18: detail cabang memuat kode, koordinat, jam operasional; tenant lain -> 404', async () => {
  const { app } = makeApp({ db: internalDb() });
  const ok = await request(app).get(`/internal/branches/${BRANCH_1}`).set(svc());
  assert.equal(ok.status, 200);
  assert.deepEqual([ok.body.code, ok.body.latitude, ok.body.longitude], ['JKS', -6.2, 106.8]);
  assert.ok(ok.body.opening_hours);
  const empty = makeApp({ db: makeDb(() => []) });
  const nf = await request(empty.app).get(`/internal/branches/${BRANCH_1}`).set({ ...svc(), 'X-Tenant-Id': TENANT_B });
  assert.equal(nf.status, 404);
  assert.equal((await request(app).get('/internal/branches/bukan-uuid').set(svc())).status, 422);
});

test('TNT-19: kebijakan efektif untuk service lain', async () => {
  const { app } = makeApp({ db: internalDb() });
  const res = await request(app).get('/internal/settings').set(svc());
  assert.equal(res.status, 200);
  assert.equal(res.body.settings.geofence_radius_m, 300);
  assert.equal(res.body.settings.quota_critical_threshold, 2);
});

test('TNT-20: batas paket + pemakaian cabang; null = tidak terbatas', async () => {
  const { app } = makeApp({ db: internalDb() });
  const res = await request(app).get('/internal/plan-limits').set(svc());
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    plan_code: 'starter',
    limits: { max_branches: 1, max_active_tutors: 20, max_active_students: 100 },
    usage: { branches: 1 },
  });
  const unlimited = makeApp({ db: internalDb({ plan: { plan_code: 'bisnis', max_branches: null, max_active_tutors: null, max_active_students: null } }) });
  const r2 = await request(unlimited.app).get('/internal/plan-limits').set(svc());
  assert.equal(r2.body.limits.max_active_students, null);
});

test('TNT-20: tenant tidak ada -> TENANT_NOT_FOUND', async () => {
  const { app } = makeApp({ db: internalDb({ plan: null }) });
  const res = await request(app).get('/internal/plan-limits').set(svc());
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'TENANT_NOT_FOUND');
});

test('TNT-17..20: hak akses — token pengguna, scope salah, tanpa token, tanpa tenant ditolak', async () => {
  const { app } = makeApp({ db: internalDb() });
  for (const path of ['/internal/branches', `/internal/branches/${BRANCH_1}`, '/internal/settings', '/internal/plan-limits']) {
    assert.equal((await request(app).get(path)).status, 401, `${path} tanpa token`);
    assert.equal((await request(app).get(path).set({ Authorization: `Bearer ${userToken()}` })).status, 403, `${path} token pengguna`);
    assert.equal((await request(app).get(path).set(svc(SERVICE_SCOPES.TENANT_RESOLVE))).status, 403, `${path} scope salah`);
    const noTenant = { Authorization: svc().Authorization };
    assert.equal((await request(app).get(path).set(noTenant)).status, 400, `${path} tanpa tenant`);
  }
});

test('TNT-16: resolusi slug tetap berfungsi (regresi fondasi)', async () => {
  const db = makeDb(() => [{ id: TENANT_A, slug: 'demo', status: 'active', timezone: 'Asia/Jakarta', name: 'Demo' }]);
  const { app } = makeApp({ db });
  const res = await request(app).get('/internal/tenants/resolve?slug=demo').set(svc(SERVICE_SCOPES.TENANT_RESOLVE));
  assert.equal(res.status, 200);
  assert.equal(res.body.tenant_id, TENANT_A);
});
