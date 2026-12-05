'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SUBSCRIPTIONS } = require('@arkela/contracts');
const { buildHandlers } = require('../src/events/handlers');
const { buildRouter } = require('../src/routes');

function listRoutes(router) {
  const out = [];
  for (const layer of router.stack) {
    if (layer.route) Object.keys(layer.route.methods).forEach((m) => out.push(`${m.toUpperCase()} ${layer.route.path}`));
    else if (layer.handle && layer.handle.stack) out.push(...listRoutes(layer.handle));
  }
  return out;
}

test('handler event sama persis dengan SUBSCRIPTIONS.tenant', () => {
  assert.deepEqual(Object.keys(buildHandlers({})).sort(), [...SUBSCRIPTIONS.tenant].sort());
});

test('semua endpoint PRD terdaftar di router', () => {
  const routes = listRoutes(buildRouter({}));
  const expected = [
      "POST /platform/api/v1/tenants",
      "GET /platform/api/v1/tenants",
      "PATCH /platform/api/v1/tenants/:id/status",
      "POST /platform/api/v1/plans",
      "POST /platform/api/v1/subscription-invoices/:id/mark-paid",
      "GET /api/v1/branches",
      "POST /api/v1/branches",
      "PATCH /api/v1/branches/:id",
      "POST /api/v1/branches/:id/rooms",
      "GET /api/v1/settings",
      "PUT /api/v1/settings",
      "GET /api/v1/me/features",
      "GET /public/v1/site",
      "PUT /api/v1/site/settings",
      "GET /internal/tenants/resolve",
      "GET /internal/branches",
      "GET /internal/branches/:id",
      "GET /internal/settings",
      "GET /internal/plan-limits"
  ];
  for (const e of expected) assert.ok(routes.includes(e), `endpoint hilang: ${e}`);
});
