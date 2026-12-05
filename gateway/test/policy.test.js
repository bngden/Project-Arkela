'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { matchGatewayRoute } = require('@arkela/contracts');
const { authorizeRequest, slugFromHost } = require('../src/policy');

const tenant = { tenant_id: 't1', slug: 'demo', status: 'active' };
const admin = { sub: 'u1', tid: 't1', roles: ['admin'], typ: 'user' };

test('rute publik lolos tanpa token', () => {
  assert.equal(authorizeRequest({ route: matchGatewayRoute('/api/v1/auth/login'), auth: null, tenant }), null);
});

test('rute tenant butuh token dengan tid sama dengan host', () => {
  const route = matchGatewayRoute('/api/v1/contracts');
  assert.equal(authorizeRequest({ route, auth: null, tenant })?.code, 'UNAUTHENTICATED');
  assert.equal(authorizeRequest({ route, auth: admin, tenant }), null);
  assert.equal(authorizeRequest({ route, auth: { ...admin, tid: 't2' }, tenant })?.code, 'TENANT_MISMATCH');
  assert.equal(authorizeRequest({ route, auth: admin, tenant: { ...tenant, status: 'suspended' } })?.code, 'TENANT_SUSPENDED');
});

test('rute platform hanya untuk super_admin; token layanan ditolak dari luar', () => {
  const route = matchGatewayRoute('/platform/api/v1/tenants');
  assert.equal(authorizeRequest({ route, auth: admin, tenant: null })?.code, 'FORBIDDEN');
  assert.equal(authorizeRequest({ route, auth: { sub: 's', roles: ['super_admin'], typ: 'user' }, tenant: null }), null);
  assert.equal(authorizeRequest({ route, auth: { sub: 'billing', typ: 'service' }, tenant: null })?.code, 'FORBIDDEN');
});

test('slug diambil dari subdomain', () => {
  assert.equal(slugFromHost('demo.arkela.local', 'arkela.local'), 'demo');
  assert.equal(slugFromHost('admin.arkela.local', 'arkela.local'), null);
  assert.equal(slugFromHost('localhost:8080', 'arkela.local'), null);
});
