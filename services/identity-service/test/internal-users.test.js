'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, userToken, serviceToken, TENANT_A } = require('./helpers');

const OWNER_BODY = { full_name: 'Budi', email: 'Budi@Cerdas.id', phone: '6281234567890', role: 'owner' };

function dbForCreate({ existing = null } = {}) {
  return makeDb((sql) => {
    if (sql.includes('FROM users u')) return existing ? [existing] : [];
    if (sql.includes('FROM roles')) return [{ id: 'role-1' }];
    if (sql.includes('INSERT INTO users')) return [{ id: '33333333-3333-4333-8333-333333333333', email: 'budi@cerdas.id', phone: '6281234567890', full_name: 'Budi', status: 'invited' }];
    return [];
  });
}

const post = (app, token, body, tenant = TENANT_A) => {
  const r = request(app).post('/internal/users').set('Authorization', `Bearer ${token}`);
  if (tenant) r.set('X-Tenant-Id', tenant);
  return r.send(body);
};

test('IDN-15: Owner baru dibuat status invited + peran + magic link + event', async () => {
  const { app, db } = makeApp({ db: dbForCreate() });
  const res = await post(app, serviceToken(), OWNER_BODY);
  assert.equal(res.status, 201);
  assert.equal(res.body.created, true);
  assert.equal(res.body.status, 'invited');
  const sqls = db.calls.map((c) => c.sql);
  assert.ok(sqls.some((s) => s.startsWith('INSERT INTO user_roles')));
  assert.ok(sqls.some((s) => s.startsWith('INSERT INTO magic_link_tokens')));
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.ok(outbox, 'event auth.magic_link_issued harus masuk outbox dalam transaksi yang sama');
  assert.equal(outbox.params[2], 'auth.magic_link_issued');
  // tenant_id dari header, email dinormalkan huruf kecil
  const insert = db.calls.find((c) => c.sql.startsWith('INSERT INTO users'));
  assert.equal(insert.params[1], TENANT_A);
  assert.equal(insert.params[2], 'budi@cerdas.id');
});

test('IDN-15: idempoten — akun yang sudah ada dikembalikan tanpa insert', async () => {
  const existing = { id: 'u-old', email: 'budi@cerdas.id', phone: '6281234567890', full_name: 'Budi', status: 'active' };
  const { app, db } = makeApp({ db: dbForCreate({ existing }) });
  const res = await post(app, serviceToken(), OWNER_BODY);
  assert.equal(res.status, 200);
  assert.equal(res.body.created, false);
  assert.equal(res.body.user_id, 'u-old');
  assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT')));
});

test('IDN-15: pencarian akun selalu dibatasi tenant_id (isolasi tenant)', async () => {
  const { app, db } = makeApp({ db: dbForCreate() });
  await post(app, serviceToken(), { ...OWNER_BODY, role: 'tutor' });
  const find = db.calls.find((c) => c.sql.includes('FROM users u'));
  assert.match(find.sql, /u\.tenant_id = \$1/);
  assert.equal(find.params[0], TENANT_A);
});

test('IDN-15: tentor langsung active dan tanpa magic link', async () => {
  const db = makeDb((sql) => {
    if (sql.includes('FROM users u')) return [];
    if (sql.includes('FROM roles')) return [{ id: 'r' }];
    if (sql.includes('INSERT INTO users')) return [{ id: 'u1', email: null, phone: '6281234567801', full_name: 'T', status: 'active' }];
    return [];
  });
  const { app } = makeApp({ db });
  const res = await post(app, serviceToken(), { full_name: 'T', phone: '6281234567801', role: 'tutor' });
  assert.equal(res.status, 201);
  const insert = db.calls.find((c) => c.sql.startsWith('INSERT INTO users'));
  assert.equal(insert.params[5], 'active');
  assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT INTO magic_link_tokens')));
});

test('IDN-15: validasi gagal (peran terlarang, tanpa kontak) -> 422', async () => {
  const { app } = makeApp({ db: dbForCreate() });
  const a = await post(app, serviceToken(), { ...OWNER_BODY, role: 'super_admin' });
  assert.equal(a.status, 422);
  const b = await post(app, serviceToken(), { full_name: 'X', role: 'owner' });
  assert.equal(b.status, 422);
  assert.equal(b.body.error.code, 'VALIDATION_ERROR');
});

test('IDN-15: hak akses — token pengguna / tanpa token / tanpa tenant ditolak', async () => {
  const { app } = makeApp({ db: dbForCreate() });
  const noAuth = await request(app).post('/internal/users').set('X-Tenant-Id', TENANT_A).send(OWNER_BODY);
  assert.equal(noAuth.status, 401);
  const asUser = await post(app, userToken(), OWNER_BODY);
  assert.equal(asUser.status, 403);
  const noTenant = await post(app, serviceToken(), OWNER_BODY, null);
  assert.equal(noTenant.status, 400);
});
