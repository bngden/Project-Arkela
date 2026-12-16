'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createLogger } = require('@arkela/common');
const { makeDb, TENANT_A } = require('./helpers');
const { runSubscriptionBilling, runRetryOwnerAccount } = require('../src/modules/platform-tenants/subscription-billing');
const { buildJobs } = require('../src/jobs');

const logger = createLogger({ service: 'tenant-job-test', level: 'silent' });
const NOW = () => new Date('2026-12-15T03:00:00Z');

function tenantRow(status) {
  return { id: TENANT_A, name: 'Demo', slug: 'demo', status, plan_code: 'reguler' };
}

function billingDb({ toInvoice = [], overdue = [], toSuspend = [], trials = [], tenantStatus = 'active', failOn } = {}) {
  return makeDb((sql) => {
    if (failOn && sql.includes(failOn)) throw new Error('boom');
    if (sql.includes('FROM subscriptions s JOIN tenants t')) return toInvoice;
    if (sql.includes("FROM subscription_invoices WHERE status = 'issued'")) return overdue;
    if (sql.includes("t.status = 'past_due' AND i.status = 'overdue'")) return toSuspend;
    if (sql.includes("status = 'trial' AND trial_ends_at")) return trials;
    if (sql.includes('count(*)')) return [{ n: 4 }];
    if (sql.includes('FROM tenants t JOIN plans') && sql.includes('FOR UPDATE')) return [tenantRow(tenantStatus)];
    return [];
  });
}

test('TNT-21: invoice H-7 diterbitkan dengan nomor ARK/INV/{YYYY}/{MM}/{urut 5 digit}', async () => {
  const db = billingDb({ toInvoice: [{ subscription_id: 's1', tenant_id: TENANT_A, price_snapshot: 299000, current_period_end: '2026-12-20' }] });
  const summary = await runSubscriptionBilling({ db, logger, now: NOW });
  assert.equal(summary.invoiced, 1);
  const ins = db.calls.find((c) => c.sql.includes('INSERT INTO subscription_invoices'));
  assert.equal(ins.params[3], 'ARK/INV/2026/12/00005');
  assert.equal(ins.params[4], '2026-12-20', 'periode berikutnya mulai saat periode lama berakhir');
  assert.equal(ins.params[5], '2027-01-20');
  assert.equal(ins.params[6], 299000);
  assert.ok(db.calls.some((c) => c.sql.includes('pg_advisory_xact_lock')), 'penomoran dikunci');
});

test('TNT-21: harga paket belum ditentukan (price_snapshot NULL) -> invoice dilewati', async () => {
  const db = billingDb({ toInvoice: [{ subscription_id: 's1', tenant_id: TENANT_A, price_snapshot: null, current_period_end: '2026-12-20' }] });
  const summary = await runSubscriptionBilling({ db, logger, now: NOW });
  assert.equal(summary.invoiced, 0);
  assert.equal(summary.skipped_no_price, 1);
  assert.ok(!db.calls.some((c) => c.sql.includes('INSERT INTO subscription_invoices')));
});

test('TNT-21: invoice lewat jatuh tempo -> overdue dan tenant active -> past_due + event', async () => {
  const db = billingDb({ overdue: [{ id: 'i1', tenant_id: TENANT_A, number: 'ARK/INV/2026/12/00001' }], tenantStatus: 'active' });
  const summary = await runSubscriptionBilling({ db, logger, now: NOW });
  assert.deepEqual([summary.overdue, summary.past_due], [1, 1]);
  assert.ok(db.calls.some((c) => c.sql.includes("SET status = 'overdue'")));
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  const data = JSON.parse(outbox.params[3]).data;
  assert.deepEqual([data.from, data.to], ['active', 'past_due']);
});

test('TNT-21: tenant yang sudah past_due tidak ditransisikan ulang', async () => {
  const db = billingDb({ overdue: [{ id: 'i1', tenant_id: TENANT_A, number: 'N' }], tenantStatus: 'past_due' });
  const summary = await runSubscriptionBilling({ db, logger, now: NOW });
  assert.equal(summary.overdue, 1);
  assert.equal(summary.past_due, 0);
  assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
});

test('TNT-21: lewat tenggang 7 hari -> suspended, tercatat di riwayat + platform_audit_logs (kriteria penerimaan)', async () => {
  const db = billingDb({ toSuspend: [{ id: TENANT_A }], tenantStatus: 'past_due' });
  const summary = await runSubscriptionBilling({ db, logger, now: NOW });
  assert.equal(summary.suspended, 1);
  const sqls = db.calls.map((c) => c.sql);
  assert.ok(sqls.some((s) => s.includes('INSERT INTO platform_audit_logs')));
  assert.ok(sqls.some((s) => s.includes('INSERT INTO tenant_status_histories')));
  const outbox = db.calls.find((c) => c.sql.startsWith('INSERT INTO outbox_events'));
  assert.deepEqual([JSON.parse(outbox.params[3]).data.from, JSON.parse(outbox.params[3]).data.to], ['past_due', 'suspended']);
  const scan = db.calls.find((c) => c.sql.includes("t.status = 'past_due' AND i.status = 'overdue'"));
  assert.deepEqual(scan.params, ['2026-12-15', 7]);
});

test('TNT-21: status berubah sejak dipindai (bukan lagi past_due) -> tidak disuspend', async () => {
  const db = billingDb({ toSuspend: [{ id: TENANT_A }], tenantStatus: 'active' });
  const summary = await runSubscriptionBilling({ db, logger, now: NOW });
  assert.equal(summary.suspended, 0);
  assert.ok(!db.calls.some((c) => c.sql.startsWith('INSERT INTO outbox_events')));
});

test('TNT-21: trial lewat +14 hari tanpa bayar -> terminated', async () => {
  const db = billingDb({ trials: [{ id: TENANT_A }], tenantStatus: 'trial' });
  const summary = await runSubscriptionBilling({ db, logger, now: NOW });
  assert.equal(summary.terminated, 1);
  const scan = db.calls.find((c) => c.sql.includes("status = 'trial' AND trial_ends_at"));
  assert.deepEqual(scan.params, ['2026-12-15', 14]);
});

test('TNT-21: kegagalan satu tenant tidak menghentikan tenant lain', async () => {
  const rows = [{ id: 'i1', tenant_id: TENANT_A, number: 'A' }, { id: 'i2', tenant_id: TENANT_A, number: 'B' }];
  let n = 0;
  const db = makeDb((sql) => {
    if (sql.includes("FROM subscription_invoices WHERE status = 'issued'")) return rows;
    if (sql.includes("SET status = 'overdue'")) { n += 1; if (n === 1) throw new Error('boom'); return []; }
    if (sql.includes('FROM tenants t JOIN plans')) return [tenantRow('past_due')];
    return [];
  });
  const summary = await runSubscriptionBilling({ db, logger, now: NOW });
  assert.equal(summary.overdue, 1, 'yang kedua tetap diproses');
  assert.equal(db.state.rollbacks, 1);
});

test('TNT-21: dijalankan ulang tanpa kandidat tidak mengubah apa pun (idempoten)', async () => {
  const db = billingDb();
  const summary = await runSubscriptionBilling({ db, logger, now: NOW });
  assert.deepEqual(Object.values(summary), [0, 0, 0, 0, 0, 0]);
  assert.ok(!db.calls.some((c) => /^(INSERT|UPDATE)/.test(c.sql)));
});

test('TNT-15: retry akun Owner memanggil Identity (idempoten) lalu mengosongkan owner_pending', async () => {
  const db = makeDb((sql) => {
    if (sql.includes('WHERE owner_pending')) return [{ id: TENANT_A, owner_email: 'budi@cerdas.id', owner_phone: '6281234567890' }];
    if (sql.includes("action = 'tenant.registered'")) return [{ owner_name: 'Budi' }];
    return [];
  });
  const calls = [];
  const internal = { post: async (...a) => { calls.push(a); return { user_id: 'owner-1' }; } };
  const { createPlatformTenantsService } = require('../src/modules/platform-tenants/platform-tenants.service');
  const service = createPlatformTenantsService({ db, internal, logger });
  const res = await runRetryOwnerAccount({ db, logger, service });
  assert.deepEqual(res, { pending: 1, ok: 1 });
  assert.equal(calls[0][2].full_name, 'Budi');
  assert.equal(calls[0][3].tenantId, TENANT_A);
  assert.equal(calls[0][3].idempotencyKey, `owner-${TENANT_A}`);
  assert.ok(db.calls.some((c) => c.sql.includes('UPDATE tenants SET owner_user_id')));
});

test('TNT-15: Identity masih mati -> tenant tetap pending dan job tidak melempar', async () => {
  const db = makeDb((sql) => (sql.includes('WHERE owner_pending') ? [{ id: TENANT_A, owner_email: 'a@b.id', owner_phone: null }] : []));
  const internal = { post: async () => { throw new Error('identity down'); } };
  const { createPlatformTenantsService } = require('../src/modules/platform-tenants/platform-tenants.service');
  const res = await runRetryOwnerAccount({ db, logger, service: createPlatformTenantsService({ db, internal, logger }) });
  assert.deepEqual(res, { pending: 1, ok: 0 });
  assert.ok(!db.calls.some((c) => c.sql.includes('UPDATE tenants SET owner_user_id')));
});

test('job terdaftar dan bukan notImplemented', () => {
  const jobs = buildJobs({});
  assert.deepEqual(jobs.map((j) => j.taskId).sort(), ['TNT-15', 'TNT-21']);
  for (const j of jobs) assert.ok(!j.run.notImplemented);
});
