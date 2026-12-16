'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, makeInternal, staff, bearer, userToken, TENANT_A, TENANT_B, ID1, ID2, ROLES } = require('./helpers');

const PKG_ROW = { id: ID1, code: 'PRIV-SD', name: 'Privat SD', class_type: 'private', max_students: 1, mode: 'home_visit', billing_scheme: 'prepaid',
  session_duration_min: 90, quota_sessions: 8, price_per_session: '150000', tutor_fee_per_session: '90000', transport_fee: '20000',
  transport_billing: 'charge_parent', registration_fee: '50000', is_active: true, is_public: true, subject_ids: [] };

const NEW_PKG = { code: 'priv-sd', name: 'Privat SD', class_type: 'private', session_duration_min: 90, price_per_session: 150000, tutor_fee_per_session: 90000, mode: 'home_visit', transport_fee: 20000, transport_billing: 'charge_parent' };

function pkgDb({ existing = null, subjectsFound = 1 } = {}) {
  return makeDb((sql) => {
    if (sql.includes('FROM packages WHERE tenant_id') && sql.includes('FOR UPDATE')) return existing ? [existing] : [];
    if (sql.includes('count(*)') && sql.includes('FROM subjects')) return [{ n: subjectsFound }];
    if (sql.includes('FROM packages p') && sql.includes('p.id = $1')) return [PKG_ROW];
    if (sql.includes('FROM packages p')) return [PKG_ROW];
    if (sql.includes('FROM levels')) return [{ id: ID1, code: 'SD', name: 'SD', sort_order: 2 }];
    if (sql.includes('FROM subjects')) return [{ id: ID2, code: 'MTK', name: 'Matematika' }];
    if (sql.includes('FROM topics')) return [ID1, ID2, ID2 + 'x'].map((id) => ({ id, subject_id: ID1, level_id: ID1, name: 'Bab', sort_order: 1 }));
    if (sql.includes('FROM holidays')) return [];
    if (sql.includes('INSERT INTO holidays')) return [{ id: ID1, branch_id: null, date: '2026-12-25', name: 'Natal' }];
    return [];
  });
}

test('MDS-15/16/17: pengguna tenant (termasuk orang tua) membaca master; tenant dari token', async () => {
  const { app, db } = makeApp({ db: pkgDb() });
  const parent = bearer(userToken({ roles: [ROLES.PARENT] }));
  assert.equal((await request(app).get('/api/v1/levels').set(parent)).body.data[0].code, 'SD');
  assert.equal((await request(app).get('/api/v1/subjects').set(parent)).body.data[0].code, 'MTK');
  const t = await request(app).get(`/api/v1/topics?subject_id=${ID1}&level_id=${ID1}&limit=2`).set(parent);
  assert.equal(t.status, 200);
  assert.equal(t.body.data.length, 2);
  assert.equal(t.body.next_cursor, ID2);
  const q = db.calls.find((c) => c.sql.includes('FROM topics'));
  assert.deepEqual(q.params.slice(0, 3), [TENANT_A, ID1, ID1]);
  assert.equal((await request(app).get('/api/v1/levels')).status, 401);
  assert.equal((await request(app).get('/api/v1/topics?subject_id=x').set(parent)).status, 422);
});

test('MDS-15: isolasi tenant — kueri memakai tenant token B, bukan A', async () => {
  const { app, db } = makeApp({ db: pkgDb() });
  await request(app).get('/api/v1/levels').set(staff({ tenantId: TENANT_B }));
  assert.equal(db.calls.find((c) => c.sql.includes('FROM levels')).params[0], TENANT_B);
  assert.deepEqual(db.state.tenants, [TENANT_B]);
});

test('MDS-18: daftar paket (staf saja) — uang berupa angka, Tentor 403', async () => {
  const { app } = makeApp({ db: pkgDb() });
  const res = await request(app).get('/api/v1/packages?is_active=true').set(staff());
  assert.equal(res.status, 200);
  assert.equal(res.body.data[0].price_per_session, 150000);
  assert.equal((await request(app).get('/api/v1/packages').set(staff({ roles: [ROLES.TUTOR] }))).status, 403);
  assert.equal((await request(app).get('/api/v1/packages?is_active=maybe').set(staff())).status, 422);
});

test('MDS-19: buat paket baru -> 201, kode huruf besar, event package.updated satu transaksi', async () => {
  const { app, db } = makeApp({ db: pkgDb() });
  const res = await request(app).post('/api/v1/packages').set(staff()).send(NEW_PKG);
  assert.equal(res.status, 201);
  const ins = db.calls.find((c) => c.sql.startsWith('INSERT INTO packages'));
  assert.equal(ins.params[2], 'PRIV-SD');
  assert.equal(ins.params[1], TENANT_A);
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(outbox.params[2], 'package.updated');
  assert.equal(db.state.commits, 1);
});

test('MDS-19: mode online memaksa transport 0 / none', async () => {
  const { app, db } = makeApp({ db: pkgDb() });
  await request(app).post('/api/v1/packages').set(staff()).send({ ...NEW_PKG, mode: 'online' });
  const ins = db.calls.find((c) => c.sql.startsWith('INSERT INTO packages'));
  const cols = ins.sql.match(/\(([^)]+)\) VALUES/)[1].split(',').map((s) => s.trim());
  assert.equal(ins.params[cols.indexOf('transport_fee')], 0);
  assert.equal(ins.params[cols.indexOf('transport_billing')], 'none');
});

test('MDS-19: kode yang ada diperbarui (200) tanpa menimpa field yang tidak dikirim; paket baru wajib lengkap', async () => {
  const { app, db } = makeApp({ db: pkgDb({ existing: { ...PKG_ROW, tenant_id: TENANT_A } }) });
  const res = await request(app).post('/api/v1/packages').set(staff()).send({ code: 'PRIV-SD', price_per_session: 175000 });
  assert.equal(res.status, 200);
  const upd = db.calls.find((c) => c.sql.startsWith('UPDATE packages'));
  assert.ok(upd.params.includes(175000));
  assert.ok(upd.params.includes('Privat SD'), 'nama lama dipertahankan');
  const fresh = makeApp({ db: pkgDb() });
  const bad = await request(fresh.app).post('/api/v1/packages').set(staff()).send({ code: 'BARU1' });
  assert.equal(bad.status, 422);
  assert.ok(bad.body.error.details.issues.length >= 4);
});

test('MDS-19: validasi — private harus 1 siswa, group min 2, harga negatif, mapel tidak ada', async () => {
  const { app } = makeApp({ db: pkgDb() });
  const post = (b) => request(app).post('/api/v1/packages').set(staff()).send({ ...NEW_PKG, ...b });
  assert.equal((await post({ max_students: 3 })).status, 422);
  assert.equal((await post({ class_type: 'group', max_students: 1 })).status, 422);
  assert.equal((await post({ class_type: 'group', max_students: 5 })).status, 201);
  assert.equal((await post({ price_per_session: -1 })).status, 422);
  assert.equal((await post({ class_type: 'bogus' })).status, 422);
  const noSubj = makeApp({ db: pkgDb({ subjectsFound: 0 }) });
  assert.equal((await request(noSubj.app).post('/api/v1/packages').set(staff()).send({ ...NEW_PKG, subject_ids: [ID1] })).status, 422);
});

test('MDS-19: hak akses — Tentor/Orang Tua 403', async () => {
  const { app } = makeApp({ db: pkgDb() });
  for (const role of [ROLES.TUTOR, ROLES.PARENT]) {
    assert.equal((await request(app).post('/api/v1/packages').set(staff({ roles: [role] })).send(NEW_PKG)).status, 403);
  }
});

test('MDS-20: katalog publik hanya paket aktif+publik, tanpa honor tentor', async () => {
  const { app, db } = makeApp({ db: pkgDb() });
  const res = await request(app).get('/public/v1/packages').set('X-Tenant-Id', TENANT_A);
  assert.equal(res.status, 200);
  const q = db.calls.find((c) => c.sql.includes('p.is_public'));
  assert.ok(q.sql.includes('p.is_active AND p.is_public'));
  assert.ok(!q.sql.includes('tutor_fee_per_session'), 'honor tentor tidak boleh dipilih');
  assert.equal((await request(app).get('/public/v1/packages')).status, 400);
});

test('MDS-21: Owner menambah libur seluruh lembaga; duplikat -> 409; format tanggal salah -> 422', async () => {
  const { app } = makeApp({ db: pkgDb() });
  const res = await request(app).post('/api/v1/holidays').set(staff()).send({ date: '2026-12-25', name: 'Natal' });
  assert.equal(res.status, 201);
  const dup = makeApp({ db: makeDb((sql) => (sql.includes('FROM holidays') ? [{ x: 1 }] : [])) });
  assert.equal((await request(dup.app).post('/api/v1/holidays').set(staff()).send({ date: '2026-12-25', name: 'Natal' })).status, 409);
  assert.equal((await request(app).post('/api/v1/holidays').set(staff()).send({ date: '25-12-2026', name: 'Natal' })).status, 422);
});

test('MDS-21: Admin hanya libur cabangnya; libur seluruh lembaga hanya Owner; cabang divalidasi ke Tenant', async () => {
  const internal = makeInternal();
  const { app } = makeApp({ db: pkgDb(), internal });
  const admin = staff({ roles: [ROLES.ADMIN], bids: [ID1] });
  assert.equal((await request(app).post('/api/v1/holidays').set(admin).send({ date: '2026-12-25', name: 'N' })).status, 403);
  assert.equal((await request(app).post('/api/v1/holidays').set(admin).send({ date: '2026-12-25', name: 'N', branch_id: ID2 })).status, 403);
  assert.equal((await request(app).post('/api/v1/holidays').set(admin).send({ date: '2026-12-25', name: 'N', branch_id: ID1 })).status, 201);
  assert.equal(internal.calls[0].path, `/internal/branches/${ID1}`);
  assert.equal(internal.calls[0].opts.tenantId, TENANT_A);
  const missing = makeApp({ db: pkgDb(), internal: makeInternal({ handlers: { [`GET /internal/branches/${ID1}`]: () => { throw Object.assign(new Error('x'), { code: 'NOT_FOUND' }); } } }) });
  assert.equal((await request(missing.app).post('/api/v1/holidays').set(staff()).send({ date: '2026-12-25', name: 'N', branch_id: ID1 })).status, 422);
});
