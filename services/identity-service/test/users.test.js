'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, makeRedis, userToken, TENANT_A, TENANT_B, ROLES } = require('./helpers');

const OWNER_ID = '88888888-8888-4888-8888-888888888888';
const STAFF_ID = '99999999-9999-4999-8999-999999999999';
const BRANCH = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const owner = () => ({ Authorization: `Bearer ${userToken({ userId: OWNER_ID })}` });

function usersDb({ target = { id: STAFF_ID, status: 'active', token_version: 1, roles: ['admin'] }, taken = false, nextVersion = 2 } = {}) {
  return makeDb((sql) => {
    if (sql.includes('FOR UPDATE OF u')) return target ? [target] : [];
    if (sql.includes('FROM roles WHERE tenant_id IS NULL')) return [{ id: 'role-admin' }];
    if (sql.includes('lower(email) = lower($2) OR phone')) return taken ? [{ '?column?': 1 }] : [];
    if (sql.includes('INSERT INTO users')) return [{ id: STAFF_ID, email: 'a@b.id', phone: '6281234567890', full_name: 'Siti', status: 'invited' }];
    if (sql.includes('SET token_version = token_version + 1')) return [{ token_version: nextVersion }];
    if (sql.includes('array_agg(r.code ORDER BY r.code)')) return [{ id: STAFF_ID, full_name: 'Siti', roles: ['admin'], permissions: [], branch_ids: [] }];
    return [];
  });
}

const INVITE = { full_name: 'Siti', email: 'Siti@Demo.id', phone: '0812-3456-7890', permissions: ['reports:view'], branch_ids: [BRANCH] };
const internalOk = () => ({ get: async () => ({ id: BRANCH }) });

test('IDN-09: daftar staf hanya milik tenant token; paginasi kursor', async () => {
  const rows = ['b', 'c', 'd'].map((x) => ({ id: `${x.repeat(8)}-${x.repeat(4)}-4${x.repeat(3)}-8${x.repeat(3)}-${x.repeat(12)}`, full_name: x, roles: ['admin'], permissions: [], branch_ids: [] }));
  const { app, db } = makeApp({ db: makeDb(() => rows) });
  const res = await request(app).get('/api/v1/users?limit=2').set(owner());
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 2);
  assert.equal(res.body.next_cursor, rows[1].id);
  const q = db.calls.find((c) => c.sql.includes('FROM users u'));
  assert.equal(q.params[0], TENANT_A);
  assert.deepEqual(q.params[4], ['owner', 'admin']);
});

test('IDN-09..13: hak akses — hanya Owner (Admin/Tentor 403, tanpa token 401)', async () => {
  const { app } = makeApp({ db: usersDb(), internal: internalOk() });
  const admin = { Authorization: `Bearer ${userToken({ roles: [ROLES.ADMIN] })}` };
  const tutor = { Authorization: `Bearer ${userToken({ roles: [ROLES.TUTOR] })}` };
  const calls = [
    (h) => request(app).get('/api/v1/users').set(h),
    (h) => request(app).post('/api/v1/users').set(h).send(INVITE),
    (h) => request(app).put(`/api/v1/users/${STAFF_ID}/roles`).set(h).send({ roles: ['admin'], permissions: [] }),
    (h) => request(app).put(`/api/v1/users/${STAFF_ID}/branches`).set(h).send({ branch_ids: [] }),
    (h) => request(app).post(`/api/v1/users/${STAFF_ID}/deactivate`).set(h),
  ];
  for (const call of calls) {
    assert.equal((await call(admin)).status, 403);
    assert.equal((await call(tutor)).status, 403);
    assert.equal((await call({})).status, 401);
  }
});

test('IDN-10: undang staf -> user invited, peran admin, izin, cabang, magic link aktivasi; nomor dinormalkan', async () => {
  const { app, db } = makeApp({ db: usersDb(), internal: internalOk() });
  const res = await request(app).post('/api/v1/users').set(owner()).send(INVITE);
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.roles, ['admin']);
  const ins = db.calls.find((c) => c.sql.includes('INSERT INTO users'));
  assert.equal(ins.params[1], TENANT_A);
  assert.equal(ins.params[2], 'siti@demo.id');
  assert.equal(ins.params[3], '6281234567890');
  assert.equal(ins.params[5], 'invited');
  const sqls = db.calls.map((c) => c.sql);
  assert.ok(sqls.some((s) => s.includes('INSERT INTO user_permissions')));
  assert.ok(sqls.some((s) => s.includes('INSERT INTO staff_branch_assignments')));
  assert.ok(sqls.some((s) => s.startsWith('INSERT INTO magic_link_tokens')));
  assert.equal(db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events')).params[2], 'auth.magic_link_issued');
  assert.equal(db.state.commits, 1);
});

test('IDN-10: email/nomor sudah dipakai -> 409; cabang tidak ada -> 422; izin/peran tidak dikenal -> 422', async () => {
  const taken = makeApp({ db: usersDb({ taken: true }), internal: internalOk() });
  assert.equal((await request(taken.app).post('/api/v1/users').set(owner()).send(INVITE)).status, 409);
  const noBranch = makeApp({ db: usersDb(), internal: { get: async () => { throw Object.assign(new Error('x'), { code: 'NOT_FOUND' }); } } });
  const r = await request(noBranch.app).post('/api/v1/users').set(owner()).send(INVITE);
  assert.equal(r.status, 422);
  assert.ok(!noBranch.db.calls.some((c) => c.sql.includes('INSERT INTO users')), 'tidak ada yang tersimpan');
  const { app } = makeApp({ db: usersDb(), internal: internalOk() });
  assert.equal((await request(app).post('/api/v1/users').set(owner()).send({ ...INVITE, permissions: ['root:all'] })).status, 422);
  assert.equal((await request(app).post('/api/v1/users').set(owner()).send({ ...INVITE, email: 'x' })).status, 422);
  assert.equal((await request(app).post('/api/v1/users').set(owner()).send({ ...INVITE, role: 'owner' })).status, 201, 'field peran diabaikan: selalu admin');
});

test('IDN-10: cabang divalidasi ke Tenant lewat klien internal dengan tenant token', async () => {
  const seen = [];
  const { app } = makeApp({ db: usersDb(), internal: { get: async (...a) => { seen.push(a); return {}; } } });
  await request(app).post('/api/v1/users').set(owner()).send(INVITE);
  assert.equal(seen[0][0], 'tenant');
  assert.equal(seen[0][1], `/internal/branches/${BRANCH}`);
  assert.equal(seen[0][2].tenantId, TENANT_A);
});

test('IDN-11: ubah peran/izin -> token_version naik, event user.roles_changed, Redis tv:<id> ditulis (token lama dicabut)', async () => {
  const redis = makeRedis();
  const { app, db } = makeApp({ db: usersDb({ nextVersion: 4 }), redis, internal: internalOk() });
  const res = await request(app).put(`/api/v1/users/${STAFF_ID}/roles`).set(owner()).send({ roles: ['admin'], permissions: ['finance:manage', 'finance:manage'] });
  assert.equal(res.status, 200);
  assert.equal(res.body.token_version, 4);
  assert.deepEqual(res.body.permissions, ['finance:manage'], 'izin dideduplikasi');
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(outbox.params[2], 'user.roles_changed');
  assert.deepEqual(JSON.parse(outbox.params[3]).data, { user_id: STAFF_ID, roles: ['admin'], token_version: 4 });
  assert.equal(redis.store.get(`tv:${STAFF_ID}`), '4');
  assert.equal(db.state.commits, 1);
});

test('IDN-11: Redis mati tidak membatalkan perubahan (DB tetap sumber kebenaran)', async () => {
  const broken = { get: async () => { throw new Error('redis down'); }, set: async () => { throw new Error('redis down'); } };
  const { app, db } = makeApp({ db: usersDb(), redis: broken, internal: internalOk() });
  const res = await request(app).put(`/api/v1/users/${STAFF_ID}/roles`).set(owner()).send({ roles: ['admin'], permissions: [] });
  assert.equal(res.status, 200);
  assert.equal(db.state.commits, 1);
});

test('IDN-11: tidak boleh mengubah diri sendiri / Owner lain; peran owner tidak dapat ditetapkan; target tenant lain -> 404', async () => {
  const self = makeApp({ db: usersDb({ target: { id: OWNER_ID, status: 'active', token_version: 1, roles: ['admin'] } }) });
  assert.equal((await request(self.app).put(`/api/v1/users/${OWNER_ID}/roles`).set(owner()).send({ roles: ['admin'], permissions: [] })).status, 403);
  const otherOwner = makeApp({ db: usersDb({ target: { id: STAFF_ID, status: 'active', token_version: 1, roles: ['owner'] } }) });
  assert.equal((await request(otherOwner.app).put(`/api/v1/users/${STAFF_ID}/roles`).set(owner()).send({ roles: ['admin'], permissions: [] })).status, 403);
  const { app, db } = makeApp({ db: usersDb() });
  assert.equal((await request(app).put(`/api/v1/users/${STAFF_ID}/roles`).set(owner()).send({ roles: ['owner'], permissions: [] })).status, 422);
  assert.equal((await request(app).put(`/api/v1/users/${STAFF_ID}/roles`).set(owner()).send({ roles: ['super_admin'], permissions: [] })).status, 422);
  const nf = makeApp({ db: usersDb({ target: null }) });
  const res = await request(nf.app).put(`/api/v1/users/${STAFF_ID}/roles`).set({ Authorization: `Bearer ${userToken({ tenantId: TENANT_B })}` }).send({ roles: ['admin'], permissions: [] });
  assert.equal(res.status, 404);
  assert.equal(nf.db.calls.find((c) => c.sql.includes('FOR UPDATE OF u')).params[1], TENANT_B);
  assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
});

test('IDN-12: ganti cabang -> baris diganti, token_version naik + Redis, event; cabang tidak ada -> 422', async () => {
  const redis = makeRedis();
  const { app, db } = makeApp({ db: usersDb({ nextVersion: 7 }), redis, internal: internalOk() });
  const res = await request(app).put(`/api/v1/users/${STAFF_ID}/branches`).set(owner()).send({ branch_ids: [BRANCH, BRANCH] });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.branch_ids, [BRANCH]);
  const sqls = db.calls.map((c) => c.sql);
  assert.ok(sqls.some((s) => s.startsWith('DELETE FROM staff_branch_assignments')));
  assert.equal(sqls.filter((s) => s.startsWith('INSERT INTO staff_branch_assignments')).length, 1);
  assert.equal(redis.store.get(`tv:${STAFF_ID}`), '7');
  assert.equal(db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events')).params[2], 'user.roles_changed');
  const bad = makeApp({ db: usersDb(), internal: { get: async () => { throw Object.assign(new Error('x'), { code: 'NOT_FOUND' }); } } });
  assert.equal((await request(bad.app).put(`/api/v1/users/${STAFF_ID}/branches`).set(owner()).send({ branch_ids: [BRANCH] })).status, 422);
  assert.equal((await request(app).put(`/api/v1/users/${STAFF_ID}/branches`).set(owner()).send({ branch_ids: ['x'] })).status, 422);
});

test('IDN-13: nonaktifkan -> status deactivated, semua refresh token dicabut, token_version naik, Redis, event user.deactivated', async () => {
  const redis = makeRedis();
  const { app, db } = makeApp({ db: usersDb({ nextVersion: 3 }), redis });
  const res = await request(app).post(`/api/v1/users/${STAFF_ID}/deactivate`).set(owner());
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { user_id: STAFF_ID, status: 'deactivated', token_version: 3 });
  const sqls = db.calls.map((c) => c.sql);
  assert.ok(sqls.some((s) => s.includes('UPDATE users SET status = $2')));
  assert.ok(sqls.some((s) => s.startsWith('UPDATE refresh_tokens SET revoked_at') && s.includes('user_id = $1')));
  assert.ok(sqls.some((s) => s.startsWith('UPDATE magic_link_tokens SET revoked_at')));
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(outbox.params[2], 'user.deactivated');
  assert.deepEqual(JSON.parse(outbox.params[3]).data, { user_id: STAFF_ID, token_version: 3 });
  assert.equal(redis.store.get(`tv:${STAFF_ID}`), '3');
});

test('IDN-13: idempoten — sudah deactivated tidak menerbitkan event lagi; diri sendiri/Owner/tenant lain ditolak', async () => {
  const done = makeApp({ db: usersDb({ target: { id: STAFF_ID, status: 'deactivated', token_version: 5, roles: ['admin'] } }) });
  const res = await request(done.app).post(`/api/v1/users/${STAFF_ID}/deactivate`).set(owner());
  assert.equal(res.status, 200);
  assert.ok(!done.db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
  const self = makeApp({ db: usersDb({ target: { id: OWNER_ID, status: 'active', token_version: 1, roles: ['admin'] } }) });
  assert.equal((await request(self.app).post(`/api/v1/users/${OWNER_ID}/deactivate`).set(owner())).status, 403);
  const ow = makeApp({ db: usersDb({ target: { id: STAFF_ID, status: 'active', token_version: 1, roles: ['owner'] } }) });
  assert.equal((await request(ow.app).post(`/api/v1/users/${STAFF_ID}/deactivate`).set(owner())).status, 403);
  const nf = makeApp({ db: usersDb({ target: null }) });
  assert.equal((await request(nf.app).post(`/api/v1/users/${STAFF_ID}/deactivate`).set(owner())).status, 404);
});

test('revoker: nilai Redis tidak pernah diturunkan', async () => {
  const redis = makeRedis();
  redis.store.set(`tv:${STAFF_ID}`, '9');
  const { app } = makeApp({ db: usersDb({ nextVersion: 3 }), redis });
  await request(app).post(`/api/v1/users/${STAFF_ID}/deactivate`).set(owner());
  assert.equal(redis.store.get(`tv:${STAFF_ID}`), '9');
});
