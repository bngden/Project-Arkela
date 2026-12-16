'use strict';

// S3 Signature V4, akses privat path-style. Kunci objek hanya dari ID internal.
const { createHmac } = require('node:crypto');
const { sha256, errors } = require('@arkela/common');
const hmac = (key, value) => createHmac('sha256', key).update(value).digest();
function signed(storage, key, method = 'GET') {
  const { endpoint, bucket, accessKey, secretKey } = storage;
  if (key && !/^tenants\/[a-f0-9-]{36}\/(invoices|receipts|payslips)\/[a-f0-9-]{36}\.pdf$/.test(key))
    throw errors.badRequest('Kunci dokumen tidak sah');
  const url = new URL('/' + bucket + (key ? '/' + key : ''), endpoint);
  if (url.hostname === 'localhost') url.hostname = '127.0.0.1';
  const time = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = time.slice(0, 8);
  const region = process.env.S3_REGION || 'us-east-1';
  const scope = [day, region, 's3', 'aws4_request'].join('/');
  const query = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': accessKey + '/' + scope,
    'X-Amz-Date': time,
    'X-Amz-Expires': '900',
    'X-Amz-SignedHeaders': 'host',
  });
  const canonical = [method, url.pathname, query.toString(), 'host:' + url.host + '\n', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const signing = [day, region, 's3', 'aws4_request'].reduce(hmac, 'AWS4' + secretKey);
  const signature = hmac(signing, ['AWS4-HMAC-SHA256', time, scope, sha256(canonical)].join('\n')).toString('hex');
  query.set('X-Amz-Signature', signature);
  url.search = query.toString();
  return url.href;
}
async function store(storage, key, body) {
  const put = (path, data) =>
    fetch(signed(storage, path, 'PUT'), {
      method: 'PUT',
      body: data,
      headers: data ? { 'Content-Type': 'application/pdf' } : {},
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
  let res = await put(key, body);
  if (res.status === 404 && process.env.NODE_ENV !== 'production') {
    const bucket = await put('');
    if (!bucket.ok && bucket.status !== 409) throw errors.of('SERVICE_UNAVAILABLE', 'Bucket PDF tidak tersedia');
    res = await put(key, body);
  }
  if (!res.ok) throw errors.of('SERVICE_UNAVAILABLE', 'Penyimpanan PDF gagal (' + res.status + ')');
}
module.exports = { signed, store };
