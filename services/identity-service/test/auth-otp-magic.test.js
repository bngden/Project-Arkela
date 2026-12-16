'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, userToken, sha256, TENANT_A, TENANT_B, ROLES } = require('./helpers');

const PHONE = '6281234567890';
const USER_ID = '77777777-7777-4777-8777-777777777777';
const TUTOR = { id: USER_ID, tenant_id: TENANT_A, phone: PHONE, status: 'active', full_name: 'Tentor', token_version: 1 };
const otpHash = (tenant, phone, code) => sha256(`${tenant}:${phone}:${code}`);
const tenantHeader = (t = TENANT_A) => ({ 'X-Tenant-Id': t });

function otpDb({ tutor = TUTOR, recent = 0, otp = null } = {}) {
  return makeDb((sql) => {
    if (sql.includes('pg_advisory_xact_lock')) return [];
    if (sql.includes('FROM otp_codes') && sql.includes('count(*)')) return [{ n: recent }];
    if (sql.includes("r.code = 'tutor'")) return tutor ? [tutor] : [];
    if (sql.includes('FROM otp_codes') && sql.includes('FOR UPDATE')) return otp ? [otp] : [];
    if (sql.includes('FROM user_roles')) return [{ code: 'tutor' }];
    return [];
  });
}

test('IDN-02: tentor terdaftar -> 202, OTP 6 digit disimpan sebagai hash + event auth.otp_requested', async () => {
  const { app, db } = makeApp({ db: otpDb() });
  const res = await request(app).post('/api/v1/auth/otp/request').set(tenantHeader()).send({ phone: '0812-3456-7890' });
  assert.equal(res.status, 202);
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(outbox.params[2], 'auth.otp_requested');
  const data = JSON.parse(outbox.params[3]).data;
  assert.match(data.code, /^\d{6}$/);
  assert.equal(data.phone, '62812' + '34567890', 'nomor dinormalkan ke 62...');
  const ins = db.calls.find((c) => c.sql.includes('INSERT INTO otp_codes'));
  assert.equal(ins.params[3], otpHash(TENANT_A, data.phone, data.code), 'hanya hash yang disimpan');
  assert.notEqual(ins.params[3], data.code);
  const ttl = new Date(ins.params[4]).getTime() - Date.now();
  assert.ok(ttl > 4.5 * 60_000 && ttl <= 5 * 60_000, 'berlaku 5 menit');
  assert.equal(ins.params[5], false);
});

test('IDN-02: nomor tak terdaftar -> respons identik (202), tanpa event, tercatat bayangan', async () => {
  const known = makeApp({ db: otpDb() });
  const unknown = makeApp({ db: otpDb({ tutor: null }) });
  const a = await request(known.app).post('/api/v1/auth/otp/request').set(tenantHeader()).send({ phone: PHONE });
  const b = await request(unknown.app).post('/api/v1/auth/otp/request').set(tenantHeader()).send({ phone: PHONE });
  assert.equal(b.status, 202);
  assert.deepEqual(b.body, a.body, 'tidak membocorkan keberadaan nomor');
  assert.ok(!unknown.db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
  assert.equal(unknown.db.calls.find((c) => c.sql.includes('INSERT INTO otp_codes')).params[5], true);
});

test('IDN-02: permintaan ke-4 dalam 10 menit -> RATE_LIMITED (kriteria penerimaan)', async () => {
  const { app, db } = makeApp({ db: otpDb({ recent: 3 }) });
  const res = await request(app).post('/api/v1/auth/otp/request').set(tenantHeader()).send({ phone: PHONE });
  assert.equal(res.status, 429);
  assert.equal(res.body.error.code, 'RATE_LIMITED');
  assert.ok(!db.calls.some((c) => c.sql.includes('INSERT INTO otp_codes')));
  const count = db.calls.find((c) => c.sql.includes('count(*)'));
  assert.deepEqual(count.params, [TENANT_A, PHONE, 10]);
  assert.ok(db.calls.some((c) => c.sql.includes('pg_advisory_xact_lock')), 'permintaan paralel diserialkan');
});

test('IDN-02: tanpa konteks tenant -> 400; nomor tidak valid -> 422', async () => {
  const { app } = makeApp({ db: otpDb() });
  assert.equal((await request(app).post('/api/v1/auth/otp/request').send({ phone: PHONE })).status, 400);
  assert.equal((await request(app).post('/api/v1/auth/otp/request').set(tenantHeader()).send({ phone: 'abc' })).status, 422);
});

test('IDN-03: OTP benar -> token terbit, OTP sekali pakai (consumed), audit sukses', async () => {
  const otp = { id: 'otp-1', code_hash: otpHash(TENANT_A, PHONE, '123456'), attempts: 0 };
  const { app, db } = makeApp({ db: otpDb({ otp }) });
  const res = await request(app).post('/api/v1/auth/otp/verify').set(tenantHeader()).send({ phone: PHONE, code: '123456', device_label: 'HP' });
  assert.equal(res.status, 200);
  assert.ok(res.body.access_token && res.body.refresh_token);
  assert.deepEqual(res.body.user.roles, ['tutor']);
  const sqls = db.calls.map((c) => c.sql);
  assert.ok(sqls.some((s) => s.includes('UPDATE otp_codes SET consumed_at')));
  assert.ok(sqls.some((s) => s.includes('INSERT INTO refresh_tokens')));
  const audit = db.calls.find((c) => c.sql.includes('INSERT INTO login_audits'));
  assert.deepEqual([audit.params[2], audit.params[3]], ['otp', true]);
  const refresh = db.calls.find((c) => c.sql.includes('INSERT INTO refresh_tokens'));
  const ttl = new Date(refresh.params[5]).getTime() - Date.now();
  assert.ok(Math.abs(ttl - 30 * 24 * 3600 * 1000) < 60_000, 'sesi tentor 30 hari');
});

test('IDN-03: OTP salah menambah percobaan (tersimpan) dan ditolak; setelah 5 percobaan ditolak walau benar', async () => {
  const otp = { id: 'otp-1', code_hash: otpHash(TENANT_A, PHONE, '123456'), attempts: 2 };
  const wrong = makeApp({ db: otpDb({ otp }) });
  const r1 = await request(wrong.app).post('/api/v1/auth/otp/verify').set(tenantHeader()).send({ phone: PHONE, code: '000000' });
  assert.equal(r1.status, 401);
  assert.equal(r1.body.error.code, 'INVALID_CREDENTIALS');
  assert.ok(wrong.db.calls.some((c) => c.sql.includes('attempts = attempts + 1')));
  assert.equal(wrong.db.state.commits, 1, 'penambahan percobaan di-commit');
  assert.equal(wrong.db.state.rollbacks, 0);

  const locked = makeApp({ db: otpDb({ otp: { ...otp, attempts: 5 } }) });
  const r2 = await request(locked.app).post('/api/v1/auth/otp/verify').set(tenantHeader()).send({ phone: PHONE, code: '123456' });
  assert.equal(r2.status, 429);
  assert.ok(!locked.db.calls.some((c) => c.sql.includes('INSERT INTO refresh_tokens')));
});

test('IDN-03: OTP kedaluwarsa/tidak ada atau nomor bukan tentor -> galat sama; format kode salah -> 422', async () => {
  const none = makeApp({ db: otpDb({ otp: null }) });
  assert.equal((await request(none.app).post('/api/v1/auth/otp/verify').set(tenantHeader()).send({ phone: PHONE, code: '123456' })).status, 401);
  const notTutor = makeApp({ db: otpDb({ tutor: null }) });
  assert.equal((await request(notTutor.app).post('/api/v1/auth/otp/verify').set(tenantHeader()).send({ phone: PHONE, code: '123456' })).status, 401);
  assert.equal((await request(none.app).post('/api/v1/auth/otp/verify').set(tenantHeader()).send({ phone: PHONE, code: '12' })).status, 422);
});

test('IDN-03: isolasi tenant — kueri OTP/tentor selalu memakai tenant dari gateway', async () => {
  const { app, db } = makeApp({ db: otpDb() });
  await request(app).post('/api/v1/auth/otp/verify').set(tenantHeader(TENANT_B)).send({ phone: PHONE, code: '123456' });
  const q = db.calls.filter((c) => c.sql.includes('FROM users u') || c.sql.includes('FROM otp_codes'));
  assert.ok(q.length >= 1);
  for (const c of q) assert.equal(c.params[0], TENANT_B);
});

const TOKEN = 'magic-token-value-1234567890-abcdef';
function magicDb(row, { user = { id: USER_ID, tenant_id: TENANT_A, status: 'active', full_name: 'Ortu', token_version: 1 } } = {}) {
  return makeDb((sql) => {
    if (sql.includes('FROM magic_link_tokens m')) return row ? [row] : [];
    if (sql.includes('SELECT * FROM users WHERE id')) return [user];
    if (sql.includes('FROM user_roles')) return [{ code: 'parent' }];
    return [];
  });
}
const futureRow = (over = {}) => ({ id: 'm1', user_id: USER_ID, tenant_id: TENANT_A, expires_at: new Date(Date.now() + 3600_000), consumed_at: null, revoked_at: null, user_status: 'invited', ...over });

test('IDN-04: magic link valid -> token sesi 30 hari, ditandai terpakai, akun invited menjadi active', async () => {
  const { app, db } = makeApp({ db: magicDb(futureRow()) });
  const res = await request(app).post('/api/v1/auth/magic-link/consume').set(tenantHeader()).send({ token: TOKEN });
  assert.equal(res.status, 200);
  assert.ok(res.body.access_token);
  const lookup = db.calls.find((c) => c.sql.includes('FROM magic_link_tokens m'));
  assert.equal(lookup.params[0], sha256(TOKEN), 'dicari lewat hash, bukan teks asli');
  const sqls = db.calls.map((c) => c.sql);
  assert.ok(sqls.some((s) => s.includes('UPDATE magic_link_tokens SET consumed_at')));
  assert.ok(sqls.some((s) => s.includes("SET status = 'active'")));
  const refresh = db.calls.find((c) => c.sql.includes('INSERT INTO refresh_tokens'));
  assert.ok(Math.abs(new Date(refresh.params[5]).getTime() - Date.now() - 30 * 24 * 3600 * 1000) < 60_000);
});

test('IDN-04: ditolak bila kedaluwarsa, sudah dipakai, dicabut, tidak dikenal, atau tenant tidak cocok', async () => {
  const cases = [
    [futureRow({ expires_at: new Date(Date.now() - 1000) }), 401, 'TOKEN_EXPIRED'],
    [futureRow({ consumed_at: new Date() }), 401, 'TOKEN_INVALID'],
    [futureRow({ revoked_at: new Date() }), 401, 'TOKEN_REVOKED'],
    [futureRow({ user_status: 'deactivated' }), 401, 'TOKEN_REVOKED'],
    [null, 401, 'TOKEN_INVALID'],
    [futureRow({ tenant_id: TENANT_B }), 401, 'TOKEN_INVALID'],
  ];
  for (const [row, status, code] of cases) {
    const { app, db } = makeApp({ db: magicDb(row) });
    const res = await request(app).post('/api/v1/auth/magic-link/consume').set(tenantHeader()).send({ token: TOKEN });
    assert.equal(res.status, status);
    assert.equal(res.body.error.code, code);
    assert.ok(!db.calls.some((c) => c.sql.includes('INSERT INTO refresh_tokens')));
  }
});

function issueDb({ target = { id: USER_ID, phone: PHONE, status: 'active' } } = {}) {
  return makeDb((sql) => (sql.includes("r.code IN ('parent', 'student')") ? (target ? [target] : []) : []));
}

test('IDN-07: Owner/Admin menerbitkan magic link -> 202, tautan lama dicabut, event auth.magic_link_issued', async () => {
  for (const role of [ROLES.OWNER, ROLES.ADMIN]) {
    const { app, db } = makeApp({ db: issueDb() });
    const res = await request(app).post(`/api/v1/users/${USER_ID}/magic-link`).set('Authorization', `Bearer ${userToken({ roles: [role] })}`);
    assert.equal(res.status, 202);
    assert.ok(res.body.expires_at);
    const sqls = db.calls.map((c) => c.sql);
    assert.ok(sqls.some((s) => s.includes('UPDATE magic_link_tokens SET revoked_at')));
    assert.ok(sqls.some((s) => s.startsWith('INSERT INTO magic_link_tokens')));
    const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
    assert.equal(outbox.params[2], 'auth.magic_link_issued');
    const data = JSON.parse(outbox.params[3]).data;
    assert.match(data.url, /^https?:\/\/.+token=/);
    const stored = db.calls.find((c) => c.sql.startsWith('INSERT INTO magic_link_tokens')).params[2];
    assert.ok(!data.url.includes(stored), 'hash yang disimpan tidak sama dengan token di URL');
  }
});

test('IDN-07: target bukan orang tua/siswa tenant ini -> 404; tanpa nomor -> 400; hak akses', async () => {
  const owner = { Authorization: `Bearer ${userToken()}` };
  const url = `/api/v1/users/${USER_ID}/magic-link`;
  const nf = makeApp({ db: issueDb({ target: null }) });
  assert.equal((await request(nf.app).post(url).set(owner)).status, 404);
  const noPhone = makeApp({ db: issueDb({ target: { id: USER_ID, phone: null, status: 'active' } }) });
  assert.equal((await request(noPhone.app).post(url).set(owner)).status, 400);
  const { app } = makeApp({ db: issueDb() });
  assert.equal((await request(app).post(url).set({ Authorization: `Bearer ${userToken({ roles: [ROLES.TUTOR] })}` })).status, 403);
  assert.equal((await request(app).post(url)).status, 401);
  assert.equal((await request(app).post('/api/v1/users/bukan-uuid/magic-link').set(owner)).status, 422);
});

test('IDN-07: isolasi tenant — pencarian target memakai tenant dari token', async () => {
  const { app, db } = makeApp({ db: issueDb({ target: null }) });
  await request(app).post(`/api/v1/users/${USER_ID}/magic-link`).set('Authorization', `Bearer ${userToken({ tenantId: TENANT_B })}`);
  const q = db.calls.find((c) => c.sql.includes("r.code IN ('parent', 'student')"));
  assert.deepEqual(q.params, [USER_ID, TENANT_B]);
});
