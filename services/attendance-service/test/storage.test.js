'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createStorage, parseSelfie, SIGNED_URL_TTL_SECONDS } = require('../src/integrations/storage');

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]).toString('base64');
const config = { endpoint: 'http://minio.local:9000', bucket: 'arkela', accessKey: 'test-key', secretKey: 'test-secret' };

test('ATT-16 memvalidasi selfie dan mengunggah ke key tenant melalui signed PUT', async () => {
  let request;
  const storage = createStorage(config, {
    now: () => new Date('2026-12-16T05:00:00.000Z'), randomId: () => 'object-id',
    fetchImpl: async (url, options) => { request = { url, options }; return { ok: true, status: 200 }; },
  });
  const key = await storage.uploadSelfie({ tenantId: 'tenant-1', sessionId: 'session-1', base64: png, mimeType: 'image/png' });
  assert.match(key, /^tenants\/tenant-1\/attendance\/session-1\/object-id\.png$/);
  assert.equal(request.options.method, 'PUT');
  assert.equal(request.options.headers['Content-Type'], 'image/png');
  assert.match(request.url, /X-Amz-Expires=900/);
  assert.ok(request.options.body instanceof Buffer);
});

test('ATT-16 signed GET berlaku 15 menit dan menolak TTL lebih panjang', () => {
  const storage = createStorage(config, { now: () => new Date('2026-12-16T05:00:00.000Z') });
  const url = storage.createSignedUrl('tenants/tenant-1/attendance/session-1/selfie.jpg');
  assert.match(url, /X-Amz-Expires=900/);
  assert.throws(() => storage.createSignedUrl('tenants/a/image.jpg', SIGNED_URL_TTL_SECONDS + 1), /maksimal 15 menit/);
});

test('ATT-16 menolak format, signature gambar, dan ukuran selfie yang tidak valid', () => {
  assert.throws(() => parseSelfie('bm90LWltYWdl', 'image/png'), /tidak cocok/);
  assert.throws(() => parseSelfie(Buffer.alloc(5 * 1024 * 1024 + 1, 1).toString('base64'), 'image/png'), /maksimal 5 MB/);
  assert.throws(() => parseSelfie('bm90LWltYWdl', 'application/pdf'), /JPEG, PNG, atau WebP/);
});
