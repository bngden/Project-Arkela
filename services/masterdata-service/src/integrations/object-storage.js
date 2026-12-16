'use strict';

const crypto = require('node:crypto');

const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
const hex = (data) => crypto.createHash('sha256').update(data).digest('hex');
const encodePath = (p) => p.split('/').map((s) => encodeURIComponent(s)).join('/');

/**
 * Klien S3/MinIO ringan (AWS Signature V4, path-style) memakai fetch bawaan Node 20.
 * Hanya yang dibutuhkan impor Excel: put & get objek. Konfigurasi dari config.storage (S3_*).
 * Usulan: pindahkan ke @arkela/common bila service lain butuh (lihat task/04-masterdata-service/CATATAN.md).
 */
function createObjectStorage({ endpoint, bucket, accessKey, secretKey, region = 'us-east-1' }, { fetchImpl = fetch, timeoutMs = 15_000 } = {}) {
  async function send(method, key, body = null) {
    const base = new URL(endpoint); // lazy: router tetap bisa dibangun tanpa konfigurasi S3 (mis. pada tes)
    const path = key ? `/${bucket}/${encodePath(key)}` : `/${bucket}`;
    const payload = body || Buffer.alloc(0);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const day = amzDate.slice(0, 8);
    const payloadHash = hex(payload);
    const headers = { host: base.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
    const signedHeaders = Object.keys(headers).sort().join(';');
    const canonical = [method, path, '', ...Object.keys(headers).sort().map((h) => `${h}:${headers[h]}`), '', signedHeaders, payloadHash].join('\n');
    const scope = `${day}/${region}/s3/aws4_request`;
    const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, hex(canonical)].join('\n');
    const signingKey = hmac(hmac(hmac(hmac(`AWS4${secretKey}`, day), region), 's3'), 'aws4_request');
    const signature = crypto.createHmac('sha256', signingKey).update(toSign).digest('hex');
    headers.authorization = `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    const { host, ...sendHeaders } = headers; // eslint-disable-line no-unused-vars
    return fetchImpl(`${base.origin}${path}`, { method, headers: sendHeaders, body: method === 'PUT' && body ? body : undefined, signal: AbortSignal.timeout(timeoutMs) });
  }

  async function put(key, body) {
    let res = await send('PUT', key, body);
    if (res.status === 404) {
      await send('PUT', ''); // bucket belum ada (lingkungan baru): buat lalu ulangi
      res = await send('PUT', key, body);
    }
    if (!res.ok) throw new Error(`Gagal menyimpan objek (HTTP ${res.status}).`);
  }

  async function get(key) {
    const res = await send('GET', key);
    if (!res.ok) throw new Error(`Gagal membaca objek (HTTP ${res.status}).`);
    return Buffer.from(await res.arrayBuffer());
  }

  return { put, get };
}

module.exports = { createObjectStorage };
