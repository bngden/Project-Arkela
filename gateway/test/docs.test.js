'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const spec = require('../openapi.json');

test('openapi memuat endpoint dan tidak membocorkan /internal', () => {
  const paths = Object.keys(spec.paths);
  assert.ok(paths.length > 50);
  assert.ok(paths.includes('/api/v1/auth/login'));
  assert.equal(paths.filter((p) => p.startsWith('/internal')).length, 0);
});
