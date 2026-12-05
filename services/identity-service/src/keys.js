'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { env, findRepoRoot, publicJwkFromPem } = require('@arkela/common');

/**
 * Memuat kunci penandatangan JWT (RS256).
 * - JWT_PRIVATE_KEY_PATH  : PEM privat (default infra/keys/jwt-private.pem; buat dengan `npm run keys:generate`)
 * - JWT_KID               : id kunci aktif (default arkela-dev-1)
 * - JWT_PREVIOUS_PUBLIC_KEY_PATH + JWT_PREVIOUS_KID : kunci lama saat rotasi (opsional)
 */
function loadKeys() {
  const root = findRepoRoot();
  const privPath = path.resolve(root, env('JWT_PRIVATE_KEY_PATH', 'infra/keys/jwt-private.pem'));
  if (!fs.existsSync(privPath)) {
    throw new Error(`Kunci JWT tidak ditemukan di ${privPath}. Jalankan: npm run keys:generate`);
  }
  const privatePem = fs.readFileSync(privPath, 'utf8');
  const privateKey = crypto.createPrivateKey(privatePem);
  const publicPem = crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' });
  const kid = env('JWT_KID', 'arkela-dev-1');

  const keys = [publicJwkFromPem(publicPem, kid)];
  const prevPath = env('JWT_PREVIOUS_PUBLIC_KEY_PATH');
  if (prevPath && fs.existsSync(path.resolve(root, prevPath))) {
    keys.push(publicJwkFromPem(fs.readFileSync(path.resolve(root, prevPath), 'utf8'), env('JWT_PREVIOUS_KID', 'arkela-prev')));
  }
  const publicKeys = new Map(keys.map((k) => [k.kid, crypto.createPublicKey({ key: k, format: 'jwk' })]));

  return {
    kid,
    privateKey,
    jwks: { keys },
    /** getKey lokal: Identity memverifikasi token tanpa memanggil JWKS miliknya sendiri. */
    getKey: async (k) => publicKeys.get(k) || null,
  };
}

module.exports = { loadKeys };
