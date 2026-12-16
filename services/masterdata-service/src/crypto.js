'use strict';

const crypto = require('node:crypto');
const { env } = require('@arkela/common');

/**
 * Enkripsi tingkat kolom (NFR-08) untuk kolom berakhiran _enc: NIK, rekening, catatan medis.
 * AES-256-GCM, format "v1:" + base64(iv[12] | tag[16] | ciphertext). Kunci dari MASTERDATA_DATA_KEY
 * (string bebas, diturunkan dengan SHA-256). Tanpa kunci hanya diizinkan di luar production.
 */
function dataKey() {
  const raw = env('MASTERDATA_DATA_KEY', '');
  if (!raw) {
    if (process.env.NODE_ENV === 'production') throw new Error('MASTERDATA_DATA_KEY wajib diisi di production.');
    return crypto.createHash('sha256').update('arkela-dev-only-data-key').digest();
  }
  return crypto.createHash('sha256').update(raw).digest();
}

function encryptField(plain) {
  if (plain === null || plain === undefined || plain === '') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', dataKey(), iv);
  const body = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return `v1:${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')}`;
}

function decryptField(stored) {
  if (!stored) return null;
  if (!String(stored).startsWith('v1:')) throw new Error('Format kolom terenkripsi tidak dikenal.');
  const raw = Buffer.from(String(stored).slice(3), 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', dataKey(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

/** Tampilkan hanya 4 karakter terakhir (respons API tidak pernah membocorkan nilai penuh). */
function maskField(stored) {
  const plain = decryptField(stored);
  if (!plain) return null;
  return `${'*'.repeat(Math.max(plain.length - 4, 0))}${plain.slice(-4)}`;
}

module.exports = { encryptField, decryptField, maskField };
