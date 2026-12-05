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

test('handler event sama persis dengan SUBSCRIPTIONS.masterdata', () => {
  assert.deepEqual(Object.keys(buildHandlers({})).sort(), [...SUBSCRIPTIONS.masterdata].sort());
});

test('semua endpoint PRD terdaftar di router', () => {
  const routes = listRoutes(buildRouter({}));
  const expected = [
      "GET /api/v1/tutors",
      "POST /api/v1/tutors",
      "GET /api/v1/tutors/:id",
      "PATCH /api/v1/tutors/:id",
      "PATCH /api/v1/tutors/:id/status",
      "PUT /api/v1/tutors/:id/competencies",
      "GET /api/v1/tutor/profile",
      "PUT /api/v1/tutors/:id/availabilities",
      "GET /api/v1/families",
      "POST /api/v1/families",
      "GET /api/v1/families/:id",
      "POST /api/v1/families/:id/addresses",
      "POST /api/v1/students",
      "PATCH /api/v1/students/:id",
      "GET /api/v1/levels",
      "GET /api/v1/subjects",
      "GET /api/v1/topics",
      "GET /api/v1/packages",
      "POST /api/v1/packages",
      "GET /public/v1/packages",
      "POST /api/v1/holidays",
      "POST /api/v1/imports",
      "POST /api/v1/imports/:id/confirm",
      "GET /internal/tutors/eligible",
      "GET /internal/tutors/:id",
      "GET /internal/packages/:id",
      "POST /internal/families-with-students",
      "GET /internal/families/:id/contacts",
      "GET /internal/family-addresses/:id"
  ];
  for (const e of expected) assert.ok(routes.includes(e), `endpoint hilang: ${e}`);
});
