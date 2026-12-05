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

test('handler event sama persis dengan SUBSCRIPTIONS.billing', () => {
  assert.deepEqual(Object.keys(buildHandlers({})).sort(), [...SUBSCRIPTIONS.billing].sort());
});

test('semua endpoint PRD terdaftar di router', () => {
  const routes = listRoutes(buildRouter({}));
  const expected = [
      "GET /api/v1/invoices",
      "GET /api/v1/invoices/:id",
      "POST /api/v1/invoices",
      "POST /api/v1/invoices/:id/items",
      "POST /api/v1/invoices/:id/issue",
      "POST /api/v1/invoices/:id/void",
      "POST /api/v1/invoices/:id/payments",
      "POST /api/v1/invoices/:id/payment-intents",
      "GET /pay/:token",
      "POST /api/v1/webhooks/midtrans",
      "GET /api/v1/quota",
      "POST /api/v1/quota/adjustments",
      "GET /internal/stats/revenue",
      "GET /internal/stats/quota",
      "POST /internal/quota/migrations"
  ];
  for (const e of expected) assert.ok(routes.includes(e), `endpoint hilang: ${e}`);
});
