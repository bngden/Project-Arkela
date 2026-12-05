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

test('handler event sama persis dengan SUBSCRIPTIONS.contract', () => {
  assert.deepEqual(Object.keys(buildHandlers({})).sort(), [...SUBSCRIPTIONS.contract].sort());
});

test('semua endpoint PRD terdaftar di router', () => {
  const routes = listRoutes(buildRouter({}));
  const expected = [
      "POST /public/v1/leads",
      "GET /api/v1/leads",
      "POST /api/v1/leads",
      "PATCH /api/v1/leads/:id",
      "POST /api/v1/trials",
      "POST /api/v1/trials/:id/evaluation",
      "POST /api/v1/contracts",
      "GET /api/v1/contracts",
      "GET /api/v1/contracts/:id",
      "PATCH /api/v1/contracts/:id",
      "POST /api/v1/contracts/:id/cancel",
      "GET /internal/contracts/:id",
      "GET /internal/stats/leads"
  ];
  for (const e of expected) assert.ok(routes.includes(e), `endpoint hilang: ${e}`);
});
