'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { makeApp, makeDb } = require('./helpers');
const totp = require('../src/totp');

const USER_ID = '88888888-8888-4888-8888-888888888888';
const PASSWORD = 'Sandi-Kuat-123';
const HASH = bcrypt.hashSync(PASSWORD, 4);

function adminDb({ roles = ['super_admin'], secret = null, enabledAt = null, lastStep = null } = {}) {
  const user = { id: USER_ID, tenant_id: null, email: 'root@arkela.id', full_name: 'Root', status: 'active', token_version: 1,
    password_hash: HASH, totp_secret_enc: secret ? totp.encryptSecret(secret) : null, totp_enabled_at: enabledAt, totp_last_step: lastStep, locked_until: null };
  return makeDb((sql) => {
    if (sql.includes('FROM users u') && sql.includes('JOIN credentials')) return [user];
    if (sql.includes('FROM user_roles')) return roles.map((code) => ({ code }));
    return [];
  });
}

const login = (app, body = {}) => request(app).post('/api/v1/auth/login').send({ email: 'root@arkela.id', password: PASSWORD, ...body });

test('IDN-20: kode TOTP mengikuti vektor RFC 6238 (SHA1, 8 digit -> 6 digit terakhir)', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // "12345678901234567890"
  assert.equal(totp.hotp(secret, Math.floor(59 / 30)), '287082');
  assert.equal(totp.hotp(secret, Math.floor(1111111109 / 30)), '081804');
});

test('IDN-20: Super Admin tanpa TOTP aktif -> ditolak 403, rahasia sementara dibuat (terenkripsi) & tidak ada token', async () => {
  const { app, db } = makeApp({ db: adminDb() });
  const res = await login(app);
  assert.equal(res.status, 403);
  assert.match(res.body.error.details.totp_setup.secret, /^[A-Z2-7]{32}$/);
  assert.match(res.body.error.details.totp_setup.otpauth_uri, /^otpauth:\/\/totp\//);
  const saved = db.calls.find((c) => c.sql.includes('SET totp_secret_enc'));
  assert.ok(saved.params[1].startsWith('v1:'), 'rahasia tersimpan terenkripsi');
  assert.ok(!saved.params[1].includes(res.body.error.details.totp_setup.secret));
  assert.ok(!db.calls.some((c) => c.sql.includes('INSERT INTO refresh_tokens')));
  assert.equal(db.state.commits, 1, 'rahasia sementara & audit di-commit');
});

test('IDN-20: setup lanjutan memakai rahasia yang sama; kode benar mengaktifkan 2FA dan menerbitkan token', async () => {
  const secret = totp.generateSecret();
  const { app, db } = makeApp({ db: adminDb({ secret }) });
  const again = await login(app);
  assert.equal(again.body.error.details.totp_setup.secret, secret);
  assert.ok(!db.calls.some((c) => c.sql.includes('SET totp_secret_enc')), 'tidak membuat rahasia baru');

  const ok = await login(app, { totp_code: totp.hotp(secret, totp.currentStep()) });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.access_token);
  const used = db.calls.find((c) => c.sql.includes('totp_last_step = $2'));
  assert.equal(used.params[2], true, 'mengaktifkan 2FA pada kode pertama');
});

test('IDN-20: 2FA aktif -> tanpa kode 401 totp_required; kode salah 401 + hitungan gagal; kode benar 200', async () => {
  const secret = totp.generateSecret();
  const { app, db } = makeApp({ db: adminDb({ secret, enabledAt: new Date().toISOString() }) });
  const none = await login(app);
  assert.equal(none.status, 401);
  assert.equal(none.body.error.details.totp_required, true);

  const wrongCode = totp.hotp(secret, totp.currentStep() + 10);
  const wrong = await login(app, { totp_code: wrongCode });
  assert.equal(wrong.status, 401);
  assert.ok(db.calls.some((c) => c.sql.includes('failed_login_count')), 'kode salah dihitung sebagai percobaan gagal');

  const ok = await login(app, { totp_code: totp.hotp(secret, totp.currentStep()) });
  assert.equal(ok.status, 200);
  assert.equal(db.calls.filter((c) => c.sql.includes('totp_last_step = $2')).at(-1).params[2], false, 'sudah aktif: tidak diaktifkan ulang');
});

test('IDN-20: kode dari langkah waktu yang sudah dipakai ditolak (anti replay)', async () => {
  const secret = totp.generateSecret();
  const step = totp.currentStep();
  const { app } = makeApp({ db: adminDb({ secret, enabledAt: new Date().toISOString(), lastStep: step }) });
  const res = await login(app, { totp_code: totp.hotp(secret, step) });
  assert.equal(res.status, 401);
});

test('IDN-20: peran non-Super Admin tidak terpengaruh; format totp_code salah -> 422', async () => {
  const { app } = makeApp({ db: adminDb({ roles: ['owner'] }) });
  assert.equal((await login(app, { totp_code: 'abc' })).status, 422);
});
