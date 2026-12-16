'use strict';

const crypto = require('node:crypto');

const MAX_SELFIE_BYTES = 5 * 1024 * 1024;
const SIGNED_URL_TTL_SECONDS = 15 * 60;
const MIME_EXTENSIONS = Object.freeze({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' });

function encode(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function hmac(key, value, encoding) {
  return crypto.createHmac('sha256', key).update(value, 'utf8').digest(encoding);
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function parseSelfie(value, mimeType) {
  if (typeof value !== 'string' || !value.trim()) throw new TypeError('Swafoto wajib diisi.');
  const match = value.match(/^data:(image\/(?:jpeg|png|webp));base64,([\s\S]+)$/i);
  const suppliedType = match ? match[1].toLowerCase() : mimeType;
  const encoded = match ? match[2] : value;
  if (!suppliedType || !MIME_EXTENSIONS[suppliedType]) throw new TypeError('Format swafoto harus JPEG, PNG, atau WebP.');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 === 1) throw new TypeError('Data swafoto base64 tidak valid.');
  const buffer = Buffer.from(encoded, 'base64');
  if (!buffer.length || buffer.length > MAX_SELFIE_BYTES) throw new TypeError('Ukuran swafoto harus maksimal 5 MB.');
  const normalized = buffer.toString('base64').replace(/=+$/, '');
  if (normalized !== encoded.replace(/=+$/, '')) throw new TypeError('Data swafoto base64 tidak valid.');
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  if ((suppliedType === 'image/jpeg' && !isJpeg) || (suppliedType === 'image/png' && !isPng) || (suppliedType === 'image/webp' && !isWebp)) {
    throw new TypeError('Isi swafoto tidak cocok dengan tipe gambar yang dikirim.');
  }
  return { buffer, mimeType: suppliedType };
}

function createStorage(config, { fetchImpl = globalThis.fetch, now = () => new Date(), randomId = () => crypto.randomUUID() } = {}) {
  if (!config || !config.endpoint || !config.bucket || !config.accessKey || !config.secretKey) {
    throw new TypeError('Konfigurasi storage S3 belum lengkap.');
  }
  const endpoint = new URL(config.endpoint);
  const region = config.region || 'us-east-1';
  const bucket = config.bucket;
  const accessKey = config.accessKey;
  const secretKey = config.secretKey;
  const basePath = endpoint.pathname.replace(/\/$/, '');

  function objectPath(key) {
    return `${basePath}/${encode(bucket)}/${key.split('/').map(encode).join('/')}`;
  }

  function presign(method, key, expiresIn = SIGNED_URL_TTL_SECONDS) {
    if (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > SIGNED_URL_TTL_SECONDS) {
      throw new RangeError('Masa berlaku signed URL maksimal 15 menit.');
    }
    const date = now();
    const amzDate = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const scope = `${dateStamp}/${region}/s3/aws4_request`;
    const credential = `${accessKey}/${scope}`;
    const query = new URLSearchParams({
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': credential,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(expiresIn),
      'X-Amz-SignedHeaders': 'host',
    });
    const canonicalQuery = [...query.entries()]
      .map(([keyName, value]) => [encode(keyName), encode(value)])
      .sort(([aKey, aValue], [bKey, bValue]) => aKey.localeCompare(bKey) || aValue.localeCompare(bValue))
      .map(([keyName, value]) => `${keyName}=${value}`).join('&');
    const host = endpoint.host;
    const canonicalRequest = [method, objectPath(key), canonicalQuery, `host:${host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\n');
    const dateKey = hmac(`AWS4${secretKey}`, dateStamp);
    const regionKey = hmac(dateKey, region);
    const serviceKey = hmac(regionKey, 's3');
    const signingKey = hmac(serviceKey, 'aws4_request');
    const signature = hmac(signingKey, stringToSign, 'hex');
    const url = new URL(endpoint.toString());
    url.pathname = objectPath(key);
    url.search = `${canonicalQuery}&X-Amz-Signature=${signature}`;
    return url.toString();
  }

  async function uploadSelfie({ tenantId, sessionId, base64, mimeType }) {
    if (!tenantId || !sessionId) throw new TypeError('tenantId dan sessionId wajib diisi.');
    const { buffer, mimeType: contentType } = parseSelfie(base64, mimeType);
    const key = `tenants/${tenantId}/attendance/${sessionId}/${randomId()}.${MIME_EXTENSIONS[contentType]}`;
    const response = await fetchImpl(presign('PUT', key), {
      method: 'PUT', headers: { 'Content-Type': contentType }, body: buffer,
    });
    if (!response.ok) throw new Error(`Unggah swafoto ke object storage gagal (${response.status}).`);
    return key;
  }

  function createSignedUrl(key, expiresIn = SIGNED_URL_TTL_SECONDS) {
    if (typeof key !== 'string' || !key.startsWith('tenants/')) throw new TypeError('Object key swafoto tidak valid.');
    return presign('GET', key, expiresIn);
  }

  return { uploadSelfie, createSignedUrl, parseSelfie };
}

module.exports = { createStorage, parseSelfie, MAX_SELFIE_BYTES, SIGNED_URL_TTL_SECONDS };
