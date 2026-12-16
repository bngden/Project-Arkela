'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, makeDb, userToken, TENANT_A, ROLES } = require('./helpers');

const auth = (token = userToken({ tenantId: null, roles: [ROLES.SUPER_ADMIN] })) => ({ Authorization: `Bearer ${token}` });
const INVOICE_ID = '44444444-4444-4444-8444-444444444444';
const SUB_ID = '55555555-5555-4555-8555-555555555555';
const NEW_BODY = {
  name: 'Bimbel Cerdas', slug: 'cerdas', owner_name: 'Budi', owner_email: 'budi@cerdas.id', owner_phone: '6281234567890',
  city: 'Yogyakarta', timezone: 'Asia/Jakarta', plan_code: 'reguler', start_date: '2026-12-10',
};

function platformDb({ slugTaken = false, plan = { id: 'plan-1', code: 'reguler', price_monthly: 299000 }, tenantStatus = 'trial', invoiceStatus = 'issued', uniqueOnInsert = false } = {}) {
  const tenant = { id: TENANT_A, name: 'Bimbel Cerdas', slug: 'cerdas', status: tenantStatus, plan_code: 'reguler' };
  return makeDb((sql) => {
    if (sql.includes('INSERT INTO idempotency_keys')) return { rows: [], rowCount: 1 };
    if (sql.includes('UPDATE idempotency_keys')) return [];
    if (sql.includes('FROM plans WHERE code = $1 AND is_available')) return plan ? [plan] : [];
    if (sql.includes('SELECT 1 FROM tenants WHERE slug')) return slugTaken ? [{ '?column?': 1 }] : [];
    if (sql.includes('INSERT INTO tenants') && uniqueOnInsert) throw Object.assign(new Error('dup'), { code: '23505' });
    if (sql.includes('INSERT INTO branches')) return [{ id: 'b1' }];
    if (sql.includes('FROM subscription_invoices') && sql.includes('FOR UPDATE')) {
      return [{ id: INVOICE_ID, tenant_id: TENANT_A, subscription_id: SUB_ID, number: 'ARK/INV/2026/12/00001', period_start: '2026-12-10', period_end: '2027-01-10', status: invoiceStatus }];
    }
    if (sql.includes('UPDATE subscription_invoices')) return [{ id: INVOICE_ID, number: 'ARK/INV/2026/12/00001', status: 'paid', paid_at: 'now' }];
    if (sql.includes('FROM tenants t JOIN plans') && sql.includes('FOR UPDATE')) return [tenant];
    if (sql.includes('FROM tenants t JOIN plans')) return [tenant];
    if (sql.includes('FROM plans WHERE code = $1 FOR UPDATE')) return [];
    if (sql.includes('INSERT INTO plans')) return [{ id: 'new-plan', code: 'premium' }];
    return [];
  });
}

const fakeInternal = (impl) => ({ post: impl || (async () => ({ user_id: '66666666-6666-4666-8666-666666666666' })) });

test('TNT-01: registrasi — tenant trial, Cabang Utama, langganan, event tenant.created dalam satu transaksi', async () => {
  const calls = [];
  const internal = fakeInternal(async (...a) => { calls.push(a); return { user_id: 'owner-1' }; });
  const { app, db } = makeApp({ db: platformDb(), internal });
  const res = await request(app).post('/platform/api/v1/tenants').set({ ...auth(), 'Idempotency-Key': 'k1' }).send(NEW_BODY);
  assert.equal(res.status, 201);
  const sqls = db.calls.map((c) => c.sql);
  for (const frag of ['INSERT INTO tenants', 'INSERT INTO branches', 'INSERT INTO subscriptions', 'INSERT INTO tenant_status_histories', 'INSERT INTO platform_audit_logs']) {
    assert.ok(sqls.some((s) => s.includes(frag)), `harus ada: ${frag}`);
  }
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(outbox.params[2], 'tenant.created');
  const tenantInsert = db.calls.find((c) => c.sql.includes('INSERT INTO tenants'));
  const trialEnds = tenantInsert.params[tenantInsert.params.length - 1];
  assert.equal(new Date(trialEnds).toISOString().slice(0, 10), '2020-12-24'.replace('2020', '2026'), 'trial 14 hari dari start_date');
  // pemanggilan Identity: peran owner, idempoten
  assert.equal(calls[0][0], 'identity');
  assert.equal(calls[0][1], '/internal/users');
  assert.equal(calls[0][2].role, 'owner');
  assert.ok(calls[0][3].idempotencyKey);
  assert.ok(sqls.some((s) => s.includes('UPDATE tenants SET owner_user_id')), 'owner_pending dibersihkan');
});

test('TNT-01: slug terpakai -> 409 CONFLICT dan tenant tidak dibuat (kriteria penerimaan)', async () => {
  const { app, db } = makeApp({ db: platformDb({ slugTaken: true }), internal: fakeInternal() });
  const res = await request(app).post('/platform/api/v1/tenants').set({ ...auth(), 'Idempotency-Key': 'k2' }).send(NEW_BODY);
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'CONFLICT');
  assert.ok(!db.calls.some((c) => c.sql.includes('INSERT INTO tenants')));
  assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
});

test('TNT-01: balapan slug (unique violation saat insert) -> 409', async () => {
  const { app } = makeApp({ db: platformDb({ uniqueOnInsert: true }), internal: fakeInternal() });
  const res = await request(app).post('/platform/api/v1/tenants').set({ ...auth(), 'Idempotency-Key': 'k3' }).send(NEW_BODY);
  assert.equal(res.status, 409);
});

test('TNT-01: Identity gagal -> tenant tetap dibuat (201), owner_pending tetap true untuk job retry', async () => {
  const internal = fakeInternal(async () => { throw new Error('identity down'); });
  const { app, db } = makeApp({ db: platformDb(), internal });
  const res = await request(app).post('/platform/api/v1/tenants').set({ ...auth(), 'Idempotency-Key': 'k4' }).send(NEW_BODY);
  assert.equal(res.status, 201);
  assert.ok(!db.calls.some((c) => c.sql.includes('UPDATE tenants SET owner_user_id')));
});

test('TNT-01: validasi — slug cadangan/format salah, paket tidak ada, tanpa Idempotency-Key', async () => {
  const { app } = makeApp({ db: platformDb(), internal: fakeInternal() });
  const send = (body, key = 'kx') => request(app).post('/platform/api/v1/tenants').set({ ...auth(), ...(key ? { 'Idempotency-Key': key } : {}) }).send(body);
  assert.equal((await send({ ...NEW_BODY, slug: 'admin' })).status, 422);
  assert.equal((await send({ ...NEW_BODY, slug: 'Ab' })).status, 422);
  assert.equal((await send({ ...NEW_BODY, slug: '-abc' })).status, 422);
  assert.equal((await send({ ...NEW_BODY, owner_email: 'bukan-email' })).status, 422);
  assert.equal((await send(NEW_BODY, null)).status, 400);
  const noPlan = makeApp({ db: platformDb({ plan: null }), internal: fakeInternal() });
  const r = await request(noPlan.app).post('/platform/api/v1/tenants').set({ ...auth(), 'Idempotency-Key': 'k5' }).send(NEW_BODY);
  assert.equal(r.status, 422);
});

test('TNT-01..05: hak akses — hanya Super Admin (Owner 403, tanpa token 401)', async () => {
  const { app } = makeApp({ db: platformDb(), internal: fakeInternal() });
  const owner = { Authorization: `Bearer ${userToken()}` };
  assert.equal((await request(app).post('/platform/api/v1/tenants').set({ ...owner, 'Idempotency-Key': 'z' }).send(NEW_BODY)).status, 403);
  assert.equal((await request(app).get('/platform/api/v1/tenants').set(owner)).status, 403);
  assert.equal((await request(app).patch(`/platform/api/v1/tenants/${TENANT_A}/status`).set(owner).send({ status: 'active' })).status, 403);
  assert.equal((await request(app).post('/platform/api/v1/plans').set(owner).send({ code: 'x1' })).status, 403);
  assert.equal((await request(app).post(`/platform/api/v1/subscription-invoices/${INVOICE_ID}/mark-paid`).set(owner)).status, 403);
  assert.equal((await request(app).get('/platform/api/v1/tenants')).status, 401);
});

test('TNT-02: filter status & kursor diteruskan ke query; status tidak dikenal -> 422', async () => {
  const { app, db } = makeApp({ db: platformDb(), internal: fakeInternal() });
  const res = await request(app).get('/platform/api/v1/tenants?status=suspended&limit=5').set(auth());
  assert.equal(res.status, 200);
  const q = db.calls.find((c) => c.sql.includes('FROM tenants t JOIN plans') && c.sql.includes('LIMIT'));
  assert.equal(q.params[0], 'suspended');
  assert.equal(q.params[3], 6);
  assert.equal((await request(app).get('/platform/api/v1/tenants?status=bogus').set(auth())).status, 422);
});

test('TNT-03: transisi sah (trial -> active) mencatat riwayat, audit, dan event tenant.status_changed', async () => {
  const { app, db } = makeApp({ db: platformDb({ tenantStatus: 'trial' }), internal: fakeInternal() });
  const res = await request(app).patch(`/platform/api/v1/tenants/${TENANT_A}/status`).set(auth()).send({ status: 'active', reason: 'Pembayaran awal' });
  assert.equal(res.status, 200);
  const sqls = db.calls.map((c) => c.sql);
  assert.ok(sqls.some((s) => s.includes('INSERT INTO tenant_status_histories')));
  assert.ok(sqls.some((s) => s.includes('INSERT INTO platform_audit_logs')));
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(outbox.params[2], 'tenant.status_changed');
  const data = JSON.parse(outbox.params[3]).data;
  assert.deepEqual([data.from, data.to, data.reason], ['trial', 'active', 'Pembayaran awal']);
  assert.equal(db.state.commits, 1);
});

test('TNT-03: transisi terlarang (active -> suspended, terminated -> active) -> 409 INVALID_STATE_TRANSITION tanpa efek', async () => {
  for (const [from, to] of [['active', 'suspended'], ['terminated', 'active'], ['trial', 'past_due']]) {
    const { app, db } = makeApp({ db: platformDb({ tenantStatus: from }), internal: fakeInternal() });
    const res = await request(app).patch(`/platform/api/v1/tenants/${TENANT_A}/status`).set(auth()).send({ status: to });
    assert.equal(res.status, 409, `${from} -> ${to}`);
    assert.equal(res.body.error.code, 'INVALID_STATE_TRANSITION');
    assert.ok(!db.calls.some((c) => c.sql.includes('UPDATE tenants SET status')), 'status tidak berubah');
    assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
  }
});

test('TNT-03: tenant tidak ada -> 404', async () => {
  const { app } = makeApp({ db: makeDb(() => []), internal: fakeInternal() });
  assert.equal((await request(app).patch(`/platform/api/v1/tenants/${TENANT_A}/status`).set(auth()).send({ status: 'active' })).status, 404);
});

test('TNT-04: kode baru membuat paket (201) dan dicatat di audit; nama wajib saat baru', async () => {
  const { app, db } = makeApp({ db: platformDb(), internal: fakeInternal() });
  const ok = await request(app).post('/platform/api/v1/plans').set(auth()).send({ code: 'premium', name: 'Premium', price_monthly: 599000, max_branches: null, modules: ['payment_gateway'] });
  assert.equal(ok.status, 201);
  assert.ok(db.calls.some((c) => c.sql.includes('INSERT INTO plans')));
  assert.ok(db.calls.some((c) => c.sql.includes('INSERT INTO platform_audit_logs')));
  const noName = await request(app).post('/platform/api/v1/plans').set(auth()).send({ code: 'premium' });
  assert.equal(noName.status, 422);
  assert.equal((await request(app).post('/platform/api/v1/plans').set(auth()).send({ code: 'p', name: 'x' })).status, 422);
  assert.equal((await request(app).post('/platform/api/v1/plans').set(auth()).send({ code: 'premium', name: 'x', price_monthly: -1 })).status, 422);
});

test('TNT-04: kode yang sudah ada diperbarui (200) tanpa menyentuh langganan berjalan', async () => {
  const existing = { id: 'p1', code: 'reguler', name: 'Reguler', price_monthly: 299000, price_yearly: null, max_branches: 3, max_active_tutors: 100, max_active_students: 500, wa_quota_monthly: null, storage_mb: null, modules: [], is_available: true };
  const db = makeDb((sql) => {
    if (sql.includes('FROM plans WHERE code = $1 FOR UPDATE')) return [existing];
    if (sql.includes('UPDATE plans')) return [{ ...existing, price_monthly: 349000 }];
    return [];
  });
  const { app } = makeApp({ db, internal: fakeInternal() });
  const res = await request(app).post('/platform/api/v1/plans').set(auth()).send({ code: 'reguler', price_monthly: 349000 });
  assert.equal(res.status, 200);
  assert.ok(!db.calls.some((c) => c.sql.includes('subscriptions')), 'price_snapshot langganan tidak diubah');
  const upd = db.calls.find((c) => c.sql.includes('UPDATE plans'));
  assert.equal(upd.params[1], 'Reguler', 'field yang tidak dikirim dipertahankan');
  assert.equal(upd.params[2], 349000);
});

test('TNT-05: mark-paid memperpanjang periode, invoice paid, tenant past_due -> active + event', async () => {
  const { app, db } = makeApp({ db: platformDb({ tenantStatus: 'past_due' }), internal: fakeInternal() });
  const res = await request(app).post(`/platform/api/v1/subscription-invoices/${INVOICE_ID}/mark-paid`).set(auth());
  assert.equal(res.status, 200);
  assert.equal(res.body.tenant.status, 'active');
  const sqls = db.calls.map((c) => c.sql);
  assert.ok(sqls.some((s) => s.includes("SET status = 'paid'")));
  assert.ok(sqls.some((s) => s.includes('UPDATE subscriptions') && s.includes('GREATEST')));
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.equal(outbox.params[2], 'tenant.status_changed');
  assert.equal(db.state.commits, 1);
});

test('TNT-05: tenant sudah active -> tanpa event status; invoice yang sudah paid/void -> 409', async () => {
  const active = makeApp({ db: platformDb({ tenantStatus: 'active' }), internal: fakeInternal() });
  const ok = await request(active.app).post(`/platform/api/v1/subscription-invoices/${INVOICE_ID}/mark-paid`).set(auth());
  assert.equal(ok.status, 200);
  assert.ok(!active.db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
  for (const st of ['paid', 'void', 'draft']) {
    const { app } = makeApp({ db: platformDb({ invoiceStatus: st }), internal: fakeInternal() });
    const res = await request(app).post(`/platform/api/v1/subscription-invoices/${INVOICE_ID}/mark-paid`).set(auth());
    assert.equal(res.status, 409, st);
  }
});

test('TNT-05: invoice tidak ada -> 404', async () => {
  const { app } = makeApp({ db: makeDb(() => []), internal: fakeInternal() });
  assert.equal((await request(app).post(`/platform/api/v1/subscription-invoices/${INVOICE_ID}/mark-paid`).set(auth())).status, 404);
});
