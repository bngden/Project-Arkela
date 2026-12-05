'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('../src');

test('ada tepat 9 service inti dengan port dan database unik', () => {
  assert.equal(c.SERVICE_KEYS.length, 9);
  const ports = new Set(c.SERVICE_KEYS.map((k) => c.SERVICES[k].port));
  const dbs = new Set(c.SERVICE_KEYS.map((k) => c.SERVICES[k].database));
  assert.equal(ports.size, 9);
  assert.equal(dbs.size, 9);
  assert.ok(!ports.has(c.GATEWAY.port));
});

test('setiap event punya tepat satu penerbit dan skema data', () => {
  for (const type of Object.values(c.EVENTS)) {
    const owners = Object.keys(c.PRODUCERS).filter((k) => c.PRODUCERS[k].includes(type));
    assert.equal(owners.length, 1, `event ${type} harus punya 1 penerbit`);
    assert.ok(c.DATA_SCHEMAS[type], `event ${type} belum punya skema`);
  }
});

test('langganan hanya merujuk event yang ada dan bukan event milik sendiri', () => {
  const all = new Set(Object.values(c.EVENTS));
  for (const [svc, list] of Object.entries(c.SUBSCRIPTIONS)) {
    for (const type of list) {
      assert.ok(all.has(type), `${svc} berlangganan event tak dikenal ${type}`);
      assert.notEqual(c.producerOf(type), svc, `${svc} tidak boleh berlangganan event miliknya sendiri (${type})`);
    }
  }
});

test('routing gateway mengarahkan path ke service yang benar', () => {
  const cases = [
    ['/api/v1/sessions/0193/check-in', 'attendance'],
    ['/api/v1/sessions/0193/reschedule', 'scheduling'],
    ['/api/v1/sessions', 'scheduling'],
    ['/api/v1/contracts/0193/job-order', 'scheduling'],
    ['/api/v1/contracts/0193/schedule/confirm', 'scheduling'],
    ['/api/v1/contracts/0193', 'contract'],
    ['/api/v1/families/me/reports', 'attendance'],
    ['/api/v1/families/0193', 'masterdata'],
    ['/api/v1/me/features', 'tenant'],
    ['/api/v1/me', 'identity'],
    ['/api/v1/webhooks/midtrans', 'billing'],
    ['/platform/api/v1/tenants', 'tenant'],
    ['/api/v1/tutor/payslips/abc', 'payroll'],
  ];
  for (const [path, svc] of cases) assert.equal(c.matchGatewayRoute(path)?.service, svc, path);
  assert.equal(c.matchGatewayRoute('/internal/sessions/1'), null);
  assert.equal(c.matchGatewayRoute('/api/v1/auth/login').access, 'public');
  assert.equal(c.matchGatewayRoute('/api/v1/auth/logout').access, 'any');
});

test('mesin status menolak transisi tidak sah', () => {
  assert.ok(c.canTransition('session', 'scheduled', 'ongoing'));
  assert.ok(!c.canTransition('session', 'reported', 'scheduled'));
  assert.throws(() => c.assertTransition('invoice', 'paid', 'void'), (e) => e.code === 'INVALID_STATE_TRANSITION');
});

test('validateEvent menerima amplop session.reported yang sah', () => {
  const u = '0193a4c2-7d1e-7b10-9f2a-5c1d2e3f4a5b';
  const env = c.validateEvent({
    event_id: u, type: c.EVENTS.SESSION_REPORTED, version: 1, occurred_at: '2026-12-07T10:31:05Z',
    tenant_id: u, request_id: 'req_1', producer: 'attendance',
    data: { session_id: u, contract_id: u, tutor_id: u, branch_id: u, mode: 'home_visit', is_substitution: false,
      starts_at: '2026-12-07T09:00:00Z', actual_duration_min: 92, reported_at: '2026-12-07T10:31:00Z',
      students: [{ student_id: u, attendance: 'present', understanding_score: 4, note_for_parent: null }] },
  });
  assert.equal(env.type, 'session.reported');
  assert.throws(() => c.validateEvent({ ...env, data: { session_id: 'x' } }));
});
