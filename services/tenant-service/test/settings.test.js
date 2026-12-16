'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, userToken, TENANT_A, BRANCH_1, BRANCH_2, ROLES } = require('./helpers');

const auth = (token) => ({ Authorization: `Bearer ${token}` });

function settingsDb({ rows = [], branchExists = true, flags, overrides = [], modules = [] } = {}) {
  return makeDb((sql) => {
    if (sql.includes('FROM settings')) return rows;
    if (sql.includes('SELECT 1 FROM branches')) return branchExists ? [{ '?column?': 1 }] : [];
    if (sql.includes('FROM feature_flags')) {
      return flags || [
        { code: 'payment_gateway', description: 'PG', default_enabled: false },
        { code: 'review_before_send', description: 'RBS', default_enabled: false },
        { code: 'audit_log', description: 'AL', default_enabled: true },
      ];
    }
    if (sql.includes('FROM tenant_feature_overrides')) return overrides;
    if (sql.includes('FROM tenants t JOIN plans')) return [{ modules }];
    return [];
  });
}

test('TNT-10: nilai efektif = default < kebijakan tenant < kebijakan cabang', async () => {
  const rows = [
    { branch_id: null, key: 'geofence_radius_m', value: 200 },
    { branch_id: BRANCH_1, key: 'geofence_radius_m', value: 75 },
    { branch_id: null, key: 'books_close_day', value: 20 },
  ];
  const { app } = makeApp({ db: settingsDb({ rows }) });
  const res = await request(app).get(`/api/v1/settings?branch_id=${BRANCH_1}`).set(auth(userToken()));
  assert.equal(res.status, 200);
  assert.equal(res.body.settings.geofence_radius_m, 75);
  assert.equal(res.body.settings.books_close_day, 20);
  assert.equal(res.body.settings.evaluation_deadline_hours, 24, 'default global');
});

test('TNT-10: Admin tidak boleh membaca cabang di luar cakupan; tutor ditolak', async () => {
  const { app } = makeApp({ db: settingsDb() });
  const admin = userToken({ roles: [ROLES.ADMIN], bids: [BRANCH_1] });
  assert.equal((await request(app).get(`/api/v1/settings?branch_id=${BRANCH_2}`).set(auth(admin))).status, 403);
  assert.equal((await request(app).get(`/api/v1/settings?branch_id=${BRANCH_1}`).set(auth(admin))).status, 200);
  assert.equal((await request(app).get('/api/v1/settings').set(auth(userToken({ roles: [ROLES.TUTOR] })))).status, 403);
});

test('TNT-10: cabang yang tidak ada -> 404', async () => {
  const { app } = makeApp({ db: settingsDb({ branchExists: false }) });
  const res = await request(app).get(`/api/v1/settings?branch_id=${BRANCH_1}`).set(auth(userToken()));
  assert.equal(res.status, 404);
});

test('TNT-11: Owner mengubah kebijakan -> upsert + event settings.updated satu transaksi', async () => {
  const { app, db } = makeApp({ db: settingsDb() });
  const res = await request(app).put('/api/v1/settings').set(auth(userToken())).send({ settings: { geofence_radius_m: 150, books_close_day: 28 } });
  assert.equal(res.status, 200);
  const upserts = db.calls.filter((c) => c.sql.includes('INSERT INTO settings'));
  assert.equal(upserts.length, 2);
  assert.equal(upserts[0].params[0], TENANT_A);
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(outbox.params[2], 'settings.updated');
  assert.deepEqual(JSON.parse(outbox.params[3]).data.keys.sort(), ['books_close_day', 'geofence_radius_m']);
  assert.equal(db.state.commits, 1);
});

test('TNT-11: validasi rentang — radius 50-1000 m, kunci tidak dikenal, tipe salah, kosong -> 422', async () => {
  const { app, db } = makeApp({ db: settingsDb() });
  const put = (settings) => request(app).put('/api/v1/settings').set(auth(userToken())).send({ settings });
  assert.equal((await put({ geofence_radius_m: 49 })).status, 422);
  assert.equal((await put({ geofence_radius_m: 1001 })).status, 422);
  assert.equal((await put({ geofence_radius_m: '100' })).status, 422);
  assert.equal((await put({ kunci_asing: 1 })).status, 422);
  assert.equal((await put({})).status, 422);
  assert.equal((await put({ geofence_radius_m: 50 })).status, 200);
  assert.equal((await put({ geofence_radius_m: 1000 })).status, 200);
  assert.ok(db.calls.filter((c) => c.sql.includes('INSERT INTO settings')).length === 2, 'input tidak valid tidak menulis');
});

test('TNT-11: hanya Owner (Admin 403); tenant dari token, bukan body', async () => {
  const { app, db } = makeApp({ db: settingsDb() });
  const admin = userToken({ roles: [ROLES.ADMIN] });
  assert.equal((await request(app).put('/api/v1/settings').set(auth(admin)).send({ settings: { geofence_radius_m: 100 } })).status, 403);
  await request(app).put('/api/v1/settings').set(auth(userToken())).send({ tenant_id: 'x', settings: { geofence_radius_m: 100 } });
  assert.deepEqual([...new Set(db.state.tenants)], [TENANT_A]);
});

test('TNT-12: fitur efektif — override tenant > modul paket > default global', async () => {
  const db = settingsDb({ modules: ['payment_gateway'], overrides: [{ flag_code: 'audit_log', enabled: false }] });
  const { app } = makeApp({ db });
  const res = await request(app).get('/api/v1/me/features').set(auth(userToken({ roles: [ROLES.PARENT] })));
  assert.equal(res.status, 200);
  const byCode = Object.fromEntries(res.body.features.map((f) => [f.code, f]));
  assert.deepEqual([byCode.payment_gateway.enabled, byCode.payment_gateway.source], [true, 'plan']);
  assert.deepEqual([byCode.audit_log.enabled, byCode.audit_log.source], [false, 'override']);
  assert.deepEqual([byCode.review_before_send.enabled, byCode.review_before_send.source], [false, 'default']);
  assert.deepEqual(res.body.enabled, ['payment_gateway']);
});

test('TNT-12: tanpa token 401', async () => {
  const { app } = makeApp({ db: settingsDb() });
  assert.equal((await request(app).get('/api/v1/me/features')).status, 401);
});
