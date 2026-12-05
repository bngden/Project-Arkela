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

test('handler event sama persis dengan SUBSCRIPTIONS.notification', () => {
  assert.deepEqual(Object.keys(buildHandlers({})).sort(), [...SUBSCRIPTIONS.notification].sort());
});

test('semua endpoint PRD terdaftar di router', () => {
  const routes = listRoutes(buildRouter({}));
  const expected = [
      "GET /api/v1/notifications",
      "POST /api/v1/notifications/:id/read",
      "POST /api/v1/broadcasts",
      "GET /api/v1/broadcasts/:id/report",
      "GET /api/v1/reports/operational-summary",
      "POST /api/v1/reports/exports",
      "GET /api/v1/reports/exports/:id",
      "POST /api/v1/tickets",
      "GET /api/v1/tickets",
      "POST /api/v1/tickets/:id/messages",
      "PATCH /api/v1/tickets/:id",
      "GET /api/v1/webhooks/whatsapp",
      "POST /api/v1/webhooks/whatsapp"
  ];
  for (const e of expected) assert.ok(routes.includes(e), `endpoint hilang: ${e}`);
});
