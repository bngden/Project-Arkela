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

test('handler event sama persis dengan SUBSCRIPTIONS.attendance', () => {
  assert.deepEqual(Object.keys(buildHandlers({})).sort(), [...SUBSCRIPTIONS.attendance].sort());
});

test('semua endpoint PRD terdaftar di router', () => {
  const routes = listRoutes(buildRouter({}));
  const expected = [
      "POST /api/v1/sessions/:id/check-in",
      "POST /api/v1/sessions/:id/check-out",
      "POST /api/v1/sessions/:id/report",
      "PATCH /api/v1/sessions/:id/report",
      "GET /api/v1/attendances/monitor",
      "GET /api/v1/attendances/:sessionId",
      "POST /api/v1/attendances/:sessionId/review",
      "GET /api/v1/attendances/reports",
      "GET /api/v1/families/me/reports",
      "GET /internal/stats/attendance"
  ];
  for (const e of expected) assert.ok(routes.includes(e), `endpoint hilang: ${e}`);
  assert.ok(routes.indexOf('GET /api/v1/attendances/reports') < routes.indexOf('GET /api/v1/attendances/:sessionId'), 'route reports harus didaftarkan sebelum route parameter sessionId');
});
