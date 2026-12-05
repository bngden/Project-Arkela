'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { signJwt, verifyJwt, publicJwkFromPem } = require('../src/auth/jwt');
const { uuidv7, safeEqual } = require('../src/ids');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const pubPem = publicKey.export({ type: 'spki', format: 'pem' });
const opts = { issuer: 'https://auth.arkela.id', audience: 'arkela-api' };
const getKey = async (kid) => (kid === 'k1' ? crypto.createPublicKey({ key: publicJwkFromPem(pubPem, 'k1'), format: 'jwk' }) : null);

test('JWT RS256 dapat ditandatangani dan diverifikasi', async () => {
  const token = signJwt({ sub: 'u1', tid: 't1', roles: ['admin'] }, { privateKey, kid: 'k1', ...opts });
  const payload = await verifyJwt(token, { getKey, ...opts });
  assert.equal(payload.sub, 'u1');
  assert.deepEqual(payload.roles, ['admin']);
});

test('JWT ditolak bila kedaluwarsa, audience salah, atau dimodifikasi', async () => {
  const expired = signJwt({ sub: 'u1' }, { privateKey, kid: 'k1', expiresInSec: -120, ...opts });
  await assert.rejects(verifyJwt(expired, { getKey, ...opts }), (e) => e.code === 'TOKEN_EXPIRED');
  const other = signJwt({ sub: 'u1' }, { privateKey, kid: 'k1', issuer: opts.issuer, audience: 'lain' });
  await assert.rejects(verifyJwt(other, { getKey, ...opts }), (e) => e.code === 'TOKEN_INVALID');
  const ok = signJwt({ sub: 'u1' }, { privateKey, kid: 'k1', ...opts });
  const [h, , s] = ok.split('.');
  const forged = `${h}.${Buffer.from(JSON.stringify({ sub: 'admin', exp: 9999999999, ...opts, iss: opts.issuer, aud: opts.audience })).toString('base64url')}.${s}`;
  await assert.rejects(verifyJwt(forged, { getKey, ...opts }), (e) => e.code === 'TOKEN_INVALID');
});

test('uuidv7 berformat benar dan terurut waktu', async () => {
  const a = uuidv7();
  await new Promise((r) => setTimeout(r, 2));
  const b = uuidv7();
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(a < b);
  assert.ok(safeEqual('abc', 'abc'));
  assert.ok(!safeEqual('abc', 'abd'));
});
