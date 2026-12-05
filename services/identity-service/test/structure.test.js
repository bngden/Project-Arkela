'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SUBSCRIPTIONS } = require('@arkela/contracts');
const { buildHandlers } = require('../src/events/handlers');
const crypto = require('node:crypto');
const { buildRouter } = require('../src/routes');

// Identity butuh kunci & config untuk membangun router.
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const STUB_DEPS = { keys: { privateKey, kid: 'test', jwks: { keys: [] } }, config: { jwt: { issuer: 'test', audience: 'test' } }, db: {} };

function listRoutes(router) {
  const out = [];
  for (const layer of router.stack) {
    if (layer.route) Object.keys(layer.route.methods).forEach((m) => out.push(`${m.toUpperCase()} ${layer.route.path}`));
    else if (layer.handle && layer.handle.stack) out.push(...listRoutes(layer.handle));
  }
  return out;
}

test('handler event sama persis dengan SUBSCRIPTIONS.identity', () => {
  assert.deepEqual(Object.keys(buildHandlers({})).sort(), [...SUBSCRIPTIONS.identity].sort());
});

test('semua endpoint PRD terdaftar di router', () => {
  const routes = listRoutes(buildRouter(STUB_DEPS));
  const expected = [
      "POST /api/v1/auth/login",
      "POST /api/v1/auth/otp/request",
      "POST /api/v1/auth/otp/verify",
      "POST /api/v1/auth/magic-link/consume",
      "POST /api/v1/auth/refresh",
      "POST /api/v1/auth/logout",
      "POST /api/v1/users/:id/magic-link",
      "GET /api/v1/me",
      "GET /api/v1/users",
      "POST /api/v1/users",
      "PUT /api/v1/users/:id/roles",
      "PUT /api/v1/users/:id/branches",
      "POST /api/v1/users/:id/deactivate",
      "POST /internal/oauth/token",
      "POST /internal/users",
      "GET /.well-known/jwks.json"
  ];
  for (const e of expected) assert.ok(routes.includes(e), `endpoint hilang: ${e}`);
});
