'use strict';

const crypto = require('node:crypto');
const { AppError } = require('../errors');

/**
 * JWT RS256 berbasis node:crypto (tanpa dependensi tambahan).
 * - signJwt()   : HANYA dipakai Identity & Access Service (pemegang kunci privat).
 * - verifyJwt() : dipakai API Gateway dan semua service (kunci publik dari JWKS).
 */
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const b64uJson = (obj) => b64u(JSON.stringify(obj));

function signJwt(payload, { privateKey, kid, expiresInSec = 900, issuer, audience }) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT', kid };
  const body = { iat: now, exp: now + expiresInSec, iss: issuer, aud: audience, ...payload };
  const signingInput = `${b64uJson(header)}.${b64uJson(body)}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput), privateKey);
  return `${signingInput}.${b64u(signature)}`;
}

function decodeJwt(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new AppError('TOKEN_INVALID');
  try {
    return {
      header: JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')),
      payload: JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')),
      signingInput: `${parts[0]}.${parts[1]}`,
      signature: Buffer.from(parts[2], 'base64url'),
    };
  } catch {
    throw new AppError('TOKEN_INVALID');
  }
}

/**
 * Verifikasi JWT. getKey(kid) harus mengembalikan KeyObject publik.
 * Melempar AppError TOKEN_INVALID / TOKEN_EXPIRED.
 */
async function verifyJwt(token, { getKey, issuer, audience, clockToleranceSec = 30 }) {
  const { header, payload, signingInput, signature } = decodeJwt(token);
  if (header.alg !== 'RS256') throw new AppError('TOKEN_INVALID', 'Algoritma token tidak didukung.');
  const key = await getKey(header.kid);
  if (!key) throw new AppError('TOKEN_INVALID', 'Kunci token tidak dikenal.');
  const ok = crypto.verify('RSA-SHA256', Buffer.from(signingInput), key, signature);
  if (!ok) throw new AppError('TOKEN_INVALID');
  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp + clockToleranceSec < now) throw new AppError('TOKEN_EXPIRED');
  if (issuer && payload.iss !== issuer) throw new AppError('TOKEN_INVALID', 'Penerbit token tidak sah.');
  if (audience && payload.aud !== audience) throw new AppError('TOKEN_INVALID', 'Audience token tidak sah.');
  return payload;
}

/** Ubah PEM publik menjadi JWK untuk endpoint JWKS. */
function publicJwkFromPem(publicPem, kid) {
  const jwk = crypto.createPublicKey(publicPem).export({ format: 'jwk' });
  return { ...jwk, kid, alg: 'RS256', use: 'sig' };
}

/**
 * Penyedia kunci dari URL JWKS dengan cache (default 10 menit).
 * Bila kid tidak ditemukan, JWKS diambil ulang sekali (mendukung rotasi kunci).
 */
function createJwksKeyProvider(jwksUrl, { ttlMs = 10 * 60 * 1000, fetchImpl = fetch } = {}) {
  let cache = new Map();
  let fetchedAt = 0;
  let inflight = null;

  async function refresh() {
    if (!inflight) {
      inflight = (async () => {
        const res = await fetchImpl(jwksUrl, { signal: AbortSignal.timeout(3000) });
        if (!res.ok) throw new AppError('SERVICE_UNAVAILABLE', 'JWKS tidak dapat diambil.');
        const { keys = [] } = await res.json();
        cache = new Map(keys.map((k) => [k.kid, crypto.createPublicKey({ key: k, format: 'jwk' })]));
        fetchedAt = Date.now();
      })().finally(() => { inflight = null; });
    }
    return inflight;
  }

  return async function getKey(kid) {
    if (!cache.size || Date.now() - fetchedAt > ttlMs) await refresh();
    if (!cache.has(kid)) await refresh();
    return cache.get(kid) || null;
  };
}

module.exports = { signJwt, verifyJwt, decodeJwt, publicJwkFromPem, createJwksKeyProvider };
