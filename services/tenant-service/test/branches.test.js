'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, userToken, TENANT_A, TENANT_B, BRANCH_1, BRANCH_2, ROLES } = require('./helpers');

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const BRANCH_ROW = { id: BRANCH_1, code: 'JKS', name: 'Cabang Utama', address: null, latitude: null, longitude: null, opening_hours: {}, is_active: true };

function branchDb({ maxBranches = 1, used = 0, uniqueViolation = false } = {}) {
  return makeDb((sql) => {
    if (sql.includes('FROM tenants t JOIN plans')) return [{ id: TENANT_A, max_branches: maxBranches }];
    if (sql.includes('count(*)')) return [{ n: used }];
    if (sql.startsWith('\n    INSERT INTO branches') || sql.includes('INSERT INTO branches')) {
      if (uniqueViolation) throw Object.assign(new Error('dup'), { code: '23505' });
      return [BRANCH_ROW];
    }
    if (sql.includes('FROM branches') && sql.includes('FOR UPDATE')) return [BRANCH_ROW];
    if (sql.includes('UPDATE branches')) return [{ ...BRANCH_ROW, latitude: -6.2, longitude: 106.8 }];
    if (sql.includes('FROM branches')) return [BRANCH_ROW];
    if (sql.includes('INSERT INTO rooms')) return [{ id: 'room-1', branch_id: BRANCH_1, name: 'R1', capacity: 4, is_active: true }];
    return [];
  });
}

test('TNT-07: Owner menambah cabang pertama dalam batas paket', async () => {
  const { app, db } = makeApp({ db: branchDb({ maxBranches: 3, used: 1 }) });
  const res = await request(app).post('/api/v1/branches').set(auth(userToken())).send({ code: 'jks', name: 'Cabang Selatan' });
  assert.equal(res.status, 201);
  const insert = db.calls.find((c) => c.sql.includes('INSERT INTO branches'));
  assert.equal(insert.params[1], TENANT_A, 'tenant_id dari token');
  assert.equal(insert.params[2], 'JKS', 'kode dinormalkan huruf besar');
  assert.deepEqual(db.state.tenants, [TENANT_A]);
});

test('TNT-07: paket Starter membuat cabang kedua -> PLAN_LIMIT_REACHED (kriteria penerimaan)', async () => {
  const { app, db } = makeApp({ db: branchDb({ maxBranches: 1, used: 1 }) });
  const res = await request(app).post('/api/v1/branches').set(auth(userToken())).send({ code: 'BDG', name: 'Bandung' });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'PLAN_LIMIT_REACHED');
  assert.ok(!db.calls.some((c) => c.sql.includes('INSERT INTO branches')), 'cabang tidak boleh dibuat');
});

test('TNT-07: paket tanpa batas (max_branches NULL) tidak dihitung', async () => {
  const { app, db } = makeApp({ db: branchDb({ maxBranches: null, used: 99 }) });
  const res = await request(app).post('/api/v1/branches').set(auth(userToken())).send({ code: 'BDG', name: 'Bandung' });
  assert.equal(res.status, 201);
  assert.ok(!db.calls.some((c) => c.sql.includes('count(*)')));
});

test('TNT-07: kode cabang duplikat -> 409 CONFLICT; kode tidak valid -> 422', async () => {
  const dup = makeApp({ db: branchDb({ maxBranches: null, uniqueViolation: true }) });
  const a = await request(dup.app).post('/api/v1/branches').set(auth(userToken())).send({ code: 'JKS', name: 'X' });
  assert.equal(a.status, 409);
  assert.equal(a.body.error.code, 'CONFLICT');
  const { app } = makeApp({ db: branchDb() });
  const b = await request(app).post('/api/v1/branches').set(auth(userToken())).send({ code: '!!', name: 'X' });
  assert.equal(b.status, 422);
});

test('TNT-07/08/09: hak akses — Admin tidak boleh membuat/mengubah cabang; tanpa token 401', async () => {
  const { app } = makeApp({ db: branchDb() });
  const admin = userToken({ roles: [ROLES.ADMIN] });
  assert.equal((await request(app).post('/api/v1/branches').set(auth(admin)).send({ code: 'BDG', name: 'B' })).status, 403);
  assert.equal((await request(app).patch(`/api/v1/branches/${BRANCH_1}`).set(auth(admin)).send({ name: 'B' })).status, 403);
  assert.equal((await request(app).get('/api/v1/branches')).status, 401);
  assert.equal((await request(app).get('/api/v1/branches').set(auth(userToken({ roles: [ROLES.TUTOR] })))).status, 403);
});

test('TNT-06: Admin hanya melihat cabang di klaim bids; Owner melihat semua', async () => {
  const { app, db } = makeApp({ db: branchDb() });
  await request(app).get('/api/v1/branches').set(auth(userToken({ roles: [ROLES.ADMIN], bids: [BRANCH_1] })));
  await request(app).get('/api/v1/branches').set(auth(userToken()));
  const [admin, owner] = db.calls.filter((c) => c.sql.includes('FROM branches'));
  assert.deepEqual(admin.params[1], [BRANCH_1]);
  assert.equal(owner.params[1], null);
});

test('TNT-06: isolasi tenant — kueri memakai tenant_id token, bukan input klien', async () => {
  const { app, db } = makeApp({ db: branchDb() });
  await request(app).get(`/api/v1/branches?tenant_id=${TENANT_B}`).set(auth(userToken({ tenantId: TENANT_A })));
  const q = db.calls.find((c) => c.sql.includes('FROM branches'));
  assert.equal(q.params[0], TENANT_A);
  assert.deepEqual([...new Set(db.state.tenants)], [TENANT_A]);
});

test('TNT-06: paginasi kursor mengembalikan next_cursor bila ada halaman berikutnya', async () => {
  const rows = [BRANCH_1, BRANCH_2, '33333333-3333-4333-8333-333333333330'].map((id) => ({ ...BRANCH_ROW, id }));
  const { app } = makeApp({ db: makeDb(() => rows) });
  const res = await request(app).get('/api/v1/branches?limit=2').set(auth(userToken()));
  assert.equal(res.body.data.length, 2);
  assert.equal(res.body.next_cursor, BRANCH_2);
});

test('TNT-08: ubah koordinat menerbitkan branch.updated dalam transaksi yang sama', async () => {
  const { app, db } = makeApp({ db: branchDb() });
  const res = await request(app).patch(`/api/v1/branches/${BRANCH_1}`).set(auth(userToken())).send({ latitude: -6.2, longitude: 106.8 });
  assert.equal(res.status, 200);
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.ok(outbox);
  assert.equal(outbox.params[2], 'branch.updated');
  assert.equal(db.state.commits, 1);
});

test('TNT-08: validasi — koordinat tidak berpasangan, jam operasional terbalik, body kosong -> 422', async () => {
  const { app } = makeApp({ db: branchDb() });
  const send = (body) => request(app).patch(`/api/v1/branches/${BRANCH_1}`).set(auth(userToken())).send(body);
  assert.equal((await send({ latitude: 1 })).status, 422);
  assert.equal((await send({ opening_hours: { 1: ['21:00', '08:00'] } })).status, 422);
  assert.equal((await send({})).status, 422);
  assert.equal((await send({ opening_hours: { 1: ['08:00', '21:00'] } })).status, 200);
});

test('TNT-08: cabang tenant lain / tidak ada -> 404 dan tidak ada event', async () => {
  const db = makeDb((sql) => (sql.includes('FROM branches') ? [] : []));
  const { app } = makeApp({ db });
  const res = await request(app).patch(`/api/v1/branches/${BRANCH_2}`).set(auth(userToken({ tenantId: TENANT_B }))).send({ name: 'X' });
  assert.equal(res.status, 404);
  assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
});

test('TNT-09: Admin tanpa izin rooms:manage ditolak; dengan izin & cabang sesuai diterima', async () => {
  const { app } = makeApp({ db: branchDb() });
  const body = { name: 'R1', capacity: 4 };
  const url = `/api/v1/branches/${BRANCH_1}/rooms`;
  assert.equal((await request(app).post(url).set(auth(userToken({ roles: [ROLES.ADMIN], bids: [BRANCH_1] }))).send(body)).status, 403);
  const withPerm = userToken({ roles: [ROLES.ADMIN], perms: ['rooms:manage'], bids: [BRANCH_1] });
  assert.equal((await request(app).post(url).set(auth(withPerm)).send(body)).status, 201);
  const otherBranch = userToken({ roles: [ROLES.ADMIN], perms: ['rooms:manage'], bids: [BRANCH_2] });
  assert.equal((await request(app).post(url).set(auth(otherBranch)).send(body)).status, 403);
  assert.equal((await request(app).post(url).set(auth(userToken())).send(body)).status, 201);
});

test('TNT-09: nama ruangan duplikat -> 409; kapasitas tidak valid -> 422', async () => {
  const db = makeDb((sql) => {
    if (sql.includes('FROM branches')) return [BRANCH_ROW];
    if (sql.includes('INSERT INTO rooms')) throw Object.assign(new Error('dup'), { code: '23505' });
    return [];
  });
  const { app } = makeApp({ db });
  const url = `/api/v1/branches/${BRANCH_1}/rooms`;
  assert.equal((await request(app).post(url).set(auth(userToken())).send({ name: 'R1', capacity: 2 })).status, 409);
  assert.equal((await request(app).post(url).set(auth(userToken())).send({ name: 'R1', capacity: 0 })).status, 422);
});
