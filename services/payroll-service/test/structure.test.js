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

test('handler event sama persis dengan SUBSCRIPTIONS.payroll', () => {
  assert.deepEqual(Object.keys(buildHandlers({})).sort(), [...SUBSCRIPTIONS.payroll].sort());
});

test('semua endpoint PRD terdaftar di router', () => {
  const routes = listRoutes(buildRouter({}));
  const expected = [
      "GET /api/v1/payroll-periods",
      "GET /api/v1/payroll-periods/:id",
      "POST /api/v1/payroll-periods/:id/close",
      "POST /api/v1/payroll-periods/:id/approve",
      "POST /api/v1/payroll-periods/:id/mark-transferred",
      "POST /api/v1/payrolls/:id/adjustments",
      "GET /api/v1/tutor/earnings",
      "GET /api/v1/tutor/payslips",
      "GET /api/v1/tutor/payslips/:id",
      "GET /internal/stats/payroll"
  ];
  for (const e of expected) assert.ok(routes.includes(e), `endpoint hilang: ${e}`);
});
