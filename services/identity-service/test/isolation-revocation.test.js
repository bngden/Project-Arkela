'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, makeRedis, userToken, serviceToken, TENANT_A, TENANT_B, ROLES } = require('./helpers');

const STAFF_ID = '99999999-9999-4999-8999-999999999999';
const OWNER_ID = '88888888-8888-4888-8888-888888888888';
const bearer = (t) => ({ Authorization: `Bearer ${t}` });

/** Meniru aturan gateway (gateway/src/app.js): token ditolak bila nilai Redis tv:<sub> > klaim tv. */
const gatewayRejects = (redisValue, tokenTv) => Boolean(redisValue) && Number(redisValue) > Number(tokenTv || 0);

function decodeClaims(token) {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
}

test('IDN-21: setelah IDN-11, versi di Redis melampaui klaim tv token lama -> gateway menjawab TOKEN_REVOKED', async () => {
  const redis = makeRedis();
  const oldToken = userToken({ userId: STAFF_ID, roles: [ROLES.ADMIN] }); // tv: 1
  const db = makeDb((sql) => {
    if (sql.includes('FOR UPDATE OF u')) return [{ id: STAFF_ID, status: 'active', token_version: 1, roles: ['admin'] }];
    if (sql.includes('FROM roles WHERE tenant_id IS NULL')) return [{ id: 'r' }];
    if (sql.includes('SET token_version = token_version + 1')) return [{ token_version: 2 }];
    return [];
  });
  const { app } = makeApp({ db, redis });
  assert.equal(gatewayRejects(redis.store.get(`tv:${STAFF_ID}`), decodeClaims(oldToken).tv), false, 'sebelum perubahan: token valid');
  const res = await request(app).put(`/api/v1/users/${STAFF_ID}/roles`).set(bearer(userToken({ userId: OWNER_ID }))).send({ roles: ['admin'], permissions: ['finance:manage'] });
  assert.equal(res.status, 200);
  assert.equal(gatewayRejects(redis.store.get(`tv:${STAFF_ID}`), decodeClaims(oldToken).tv), true, 'sesudah perubahan: token lama dicabut');
  assert.equal(gatewayRejects(redis.store.get(`tv:${STAFF_ID}`), 2), false, 'token baru (tv=2) tetap valid');
});

test('IDN-21: tenant dibekukan -> semua pengguna tenant itu tercabut, tenant lain tidak', async () => {
  const { buildHandlers } = require('../src/events/handlers');
  const { createLogger } = require('@arkela/common');
  const redis = makeRedis();
  const rowsFor = { [TENANT_A]: [{ id: 'ua1', token_version: 2 }, { id: 'ua2', token_version: 2 }], [TENANT_B]: [{ id: 'ub1', token_version: 1 }] };
  const db = makeDb((sql, params) => (sql.includes('UPDATE users') ? rowsFor[params[0]] : []));
  const handlers = buildHandlers({ config: {}, logger: createLogger({ service: 't', level: 'silent' }), redis });
  const event = { type: 'tenant.status_changed', tenant_id: TENANT_A, data: { tenant_id: TENANT_A, from: 'past_due', to: 'suspended' } };
  await db.withTenant(TENANT_A, (client) => handlers['tenant.status_changed'](event, { client, logger: createLogger({ service: 't', level: 'silent' }) }));
  assert.equal(redis.store.get('tv:ua1'), '2');
  assert.equal(redis.store.get('tv:ua2'), '2');
  assert.equal(redis.store.has('tv:ub1'), false);
});

test('IDN-21: token tenant A tidak dapat mengelola/membaca staf tenant B (semua kueri memakai tenant dari token)', async () => {
  const seen = [];
  const db = makeDb((sql, params) => {
    if (sql.includes('FOR UPDATE OF u') || sql.includes('FROM users u')) seen.push(params);
    return [];
  });
  const { app } = makeApp({ db, internal: { get: async () => ({}) } });
  const asA = bearer(userToken({ userId: OWNER_ID, tenantId: TENANT_A }));
  assert.equal((await request(app).put(`/api/v1/users/${STAFF_ID}/roles`).set(asA).send({ roles: ['admin'], permissions: [] })).status, 404);
  assert.equal((await request(app).put(`/api/v1/users/${STAFF_ID}/branches`).set(asA).send({ branch_ids: [] })).status, 404);
  assert.equal((await request(app).post(`/api/v1/users/${STAFF_ID}/deactivate`).set(asA)).status, 404);
  assert.equal((await request(app).get('/api/v1/users').set(asA)).status, 200);
  assert.equal(seen.length, 4);
  for (const params of seen) assert.ok(params.includes(TENANT_A) && !params.includes(TENANT_B));
});

test('IDN-21: tenant_id dari body/query diabaikan — /internal/users memakai header tenant token layanan', async () => {
  const db = makeDb((sql) => {
    if (sql.includes('FROM roles')) return [{ id: 'r' }];
    if (sql.includes('INSERT INTO users')) return [{ id: 'u', email: 'a@b.id', phone: null, full_name: 'A', status: 'invited' }];
    return [];
  });
  const { app } = makeApp({ db });
  await request(app).post(`/internal/users?tenant_id=${TENANT_B}`).set({ ...bearer(serviceToken()), 'X-Tenant-Id': TENANT_A })
    .send({ tenant_id: TENANT_B, full_name: 'A', email: 'a@b.id', role: 'owner' });
  assert.equal(db.calls.find((c) => c.sql.includes('INSERT INTO users')).params[1], TENANT_A);
});
