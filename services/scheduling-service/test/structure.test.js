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

test('handler event sama persis dengan SUBSCRIPTIONS.scheduling', () => {
  assert.deepEqual(Object.keys(buildHandlers({})).sort(), [...SUBSCRIPTIONS.scheduling].sort());
});

test('semua endpoint PRD terdaftar di router', () => {
  const routes = listRoutes(buildRouter({}));
  const expected = [
      "POST /api/v1/contracts/:id/job-order",
      "GET /api/v1/job-orders",
      "GET /api/v1/job-orders/:id/applications",
      "GET /api/v1/job-orders/:id/broadcast-text",
      "GET /api/v1/tutor/job-orders",
      "POST /api/v1/job-orders/:id/applications",
      "POST /api/v1/job-orders/:id/applications/:applicationId/withdraw",
      "POST /api/v1/job-orders/:id/assign",
      "GET /j/:code",
      "POST /api/v1/contracts/:id/schedule/confirm",
      "GET /api/v1/sessions",
      "GET /api/v1/tutor/sessions",
      "GET /api/v1/sessions/:id",
      "POST /api/v1/sessions/:id/reschedule",
      "POST /api/v1/sessions/:id/substitute",
      "POST /api/v1/sessions/:id/cancel",
      "POST /api/v1/reschedule-requests",
      "POST /api/v1/reschedule-requests/:id/decide",
      "GET /internal/sessions/:id",
      "POST /internal/conflict-check",
      "GET /internal/stats/sessions"
  ];
  for (const e of expected) assert.ok(routes.includes(e), `endpoint hilang: ${e}`);
});
