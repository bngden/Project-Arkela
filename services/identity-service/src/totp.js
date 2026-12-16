'use strict';

const crypto = require('node:crypto');
const { env } = require('@arkela/common');

const STEP_SECONDS = 30;
const DIGITS = 6;
const WINDOW = 1; // toleransi selisih jam +-1 langkah (30 dtk)
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Kunci enkripsi rahasia TOTP (AES-256-GCM) dari IDENTITY_DATA_KEY; tanpa kunci hanya boleh di luar production. */
function dataKey() {
  const raw = env('IDENTITY_DATA_KEY', '');
  if (!raw) {
    if (process.env.NODE_ENV === 'production') throw new Error('IDENTITY_DATA_KEY wajib diisi di production.');
    return crypto.createHash('sha256').update('arkela-dev-only-identity-key').digest();
  }
  return crypto.createHash('sha256').update(raw).digest();
}

function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', dataKey(), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return `v1:${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')}`;
}

function decryptSecret(stored) {
  if (!stored || !stored.startsWith('v1:')) throw new Error('Format rahasia TOTP tidak dikenal.');
  const raw = Buffer.from(stored.slice(3), 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', dataKey(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of str.replace(/=+$/, '').toUpperCase()) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error('Karakter base32 tidak valid.');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateSecret() {
  return base32Encode(crypto.randomBytes(20));
}

/** RFC 4226 HOTP. */
function hotp(secretBase32, counter) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', base32Decode(secretBase32)).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return String(code).padStart(DIGITS, '0');
}

const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

/**
 * RFC 6238. Mengembalikan langkah waktu yang cocok, atau null bila salah / langkah sudah pernah dipakai
 * (lastStep) sehingga satu kode tidak dapat dipakai dua kali.
 */
function verifyTotp(secretBase32, code, { lastStep = null, now = Date.now() } = {}) {
  const step = currentStep(now);
  for (let delta = -WINDOW; delta <= WINDOW; delta += 1) {
    const candidate = step + delta;
    if (lastStep !== null && lastStep !== undefined && candidate <= Number(lastStep)) continue;
    const expected = hotp(secretBase32, candidate);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(code).padStart(DIGITS, '0')))) return candidate;
  }
  return null;
}

function otpauthUri({ secret, account, issuer = 'Arkela' }) {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

module.exports = { generateSecret, encryptSecret, decryptSecret, hotp, verifyTotp, otpauthUri, currentStep };
