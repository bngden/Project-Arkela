'use strict';

const crypto = require('node:crypto');

/**
 * UUID v7 (terurut waktu) sesuai konvensi SRS Bab 9.1.
 * Pakai untuk id baru yang dibuat di aplikasi (mis. event_id, id entitas).
 */
function uuidv7() {
  const bytes = crypto.randomBytes(16);
  const ts = BigInt(Date.now());
  bytes[0] = Number((ts >> 40n) & 0xffn);
  bytes[1] = Number((ts >> 32n) & 0xffn);
  bytes[2] = Number((ts >> 24n) & 0xffn);
  bytes[3] = Number((ts >> 16n) & 0xffn);
  bytes[4] = Number((ts >> 8n) & 0xffn);
  bytes[5] = Number(ts & 0xffn);
  bytes[6] = (bytes[6] & 0x0f) | 0x70; // versi 7
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // varian RFC 4122
  const h = bytes.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Hash SHA-256 heksadesimal, dipakai untuk menyimpan token/OTP/kunci idempotensi. */
function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

/** String acak aman untuk refresh token, magic link, dsb. */
function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

/** Perbandingan waktu-konstan untuk tanda tangan webhook. */
function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = { uuidv7, sha256, randomToken, safeEqual };
