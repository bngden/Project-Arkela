'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, userToken, TENANT_A, TENANT_B, ROLES } = require('./helpers');

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const SITE = { tagline: 'Belajar nyaman', about: 'Tentang kami', contact_phone: '6281200000000', contact_email: null, hero_image_key: null, sections: [{ type: 'hero' }], updated_at: 'now' };

function siteDb({ status = 'active', tenantExists = true, site = SITE } = {}) {
  return makeDb((sql) => {
    if (sql.includes('FROM tenants WHERE id')) return tenantExists ? [{ id: TENANT_A, name: 'Demo', slug: 'demo', status, city: 'Jakarta', brand_color: '#1E2A78' }] : [];
    if (sql.includes('FROM site_settings')) return site ? [site] : [];
    if (sql.includes('INSERT INTO site_settings')) return [{ ...SITE, tagline: 'Baru' }];
    return [];
  });
}

test('TNT-13: konten situs untuk tenant dari header X-Tenant-Id (tanpa login)', async () => {
  const { app, db } = makeApp({ db: siteDb() });
  const res = await request(app).get('/public/v1/site').set('X-Tenant-Id', TENANT_A);
  assert.equal(res.status, 200);
  assert.equal(res.body.maintenance, false);
  assert.equal(res.body.tagline, 'Belajar nyaman');
  assert.deepEqual(db.state.tenants, [TENANT_A]);
});

test('TNT-13: tenant suspended/terminated -> mode pemeliharaan tanpa konten', async () => {
  for (const status of ['suspended', 'terminated']) {
    const { app } = makeApp({ db: siteDb({ status }) });
    const res = await request(app).get('/public/v1/site').set('X-Tenant-Id', TENANT_A);
    assert.equal(res.status, 200);
    assert.equal(res.body.maintenance, true);
    assert.equal(res.body.tagline, undefined);
    assert.equal(res.body.sections, undefined);
  }
});

test('TNT-13: tanpa header tenant -> 400; tenant tidak ada -> 404; konten belum diisi -> nilai kosong', async () => {
  const { app } = makeApp({ db: siteDb() });
  assert.equal((await request(app).get('/public/v1/site')).status, 400);
  const nf = makeApp({ db: siteDb({ tenantExists: false }) });
  assert.equal((await request(nf.app).get('/public/v1/site').set('X-Tenant-Id', TENANT_B)).status, 404);
  const empty = makeApp({ db: siteDb({ site: null }) });
  const res = await request(empty.app).get('/public/v1/site').set('X-Tenant-Id', TENANT_A);
  assert.equal(res.body.tagline, null);
  assert.deepEqual(res.body.sections, []);
});

test('TNT-14: Owner mengubah konten (patch parsial, tenant dari token)', async () => {
  const { app, db } = makeApp({ db: siteDb() });
  const res = await request(app).put('/api/v1/site/settings').set(auth(userToken())).send({ tenant_id: TENANT_B, tagline: 'Baru', sections: [{ type: 'hero', title: 'Halo' }] });
  assert.equal(res.status, 200);
  const up = db.calls.find((c) => c.sql.includes('INSERT INTO site_settings'));
  assert.equal(up.params[0], TENANT_A, 'tenant dari token, bukan body');
  assert.ok(up.sql.includes('tagline = EXCLUDED.tagline'));
  assert.ok(!up.sql.includes('about = EXCLUDED.about'), 'field yang tidak dikirim tidak diubah');
});

test('TNT-14: validasi — body kosong, email/telepon salah -> 422', async () => {
  const { app } = makeApp({ db: siteDb() });
  const put = (b) => request(app).put('/api/v1/site/settings').set(auth(userToken())).send(b);
  assert.equal((await put({})).status, 422);
  assert.equal((await put({ contact_email: 'x' })).status, 422);
  assert.equal((await put({ contact_phone: 'abc' })).status, 422);
  assert.equal((await put({ contact_phone: null })).status, 200);
});

test('TNT-14: hak akses — Admin/Tentor 403, tanpa token 401', async () => {
  const { app } = makeApp({ db: siteDb() });
  const put = (t) => request(app).put('/api/v1/site/settings').set(t ? auth(t) : {}).send({ tagline: 'x' });
  assert.equal((await put(userToken({ roles: [ROLES.ADMIN] }))).status, 403);
  assert.equal((await put(userToken({ roles: [ROLES.TUTOR] }))).status, 403);
  assert.equal((await put(null)).status, 401);
});
