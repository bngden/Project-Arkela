'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID: id } = require('node:crypto');
const { EVENTS, ROLES } = require('@arkela/contracts');
const fs = require('node:fs');
const path = require('node:path');
async function setup(t) {
  const { PGlite } = require(process.env.ARKELA_PGLITE);
  const sql = new PGlite();
  t.after(() => sql.close());
  const dir = path.join(__dirname, '../migrations');
  for (const file of fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort())
    await sql.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
  const tenantId = id();
  const db = {
    query: sql.query.bind(sql),
    withTenant: (tenant, fn) =>
      sql.transaction(async (c) => {
        await c.query("SELECT set_config('app.current_tenant',$1,true)", [tenant]);
        return fn(c);
      }),
  };
  const req = { tenantId, auth: { userId: id(), roles: [ROLES.OWNER] }, valid: {} };
  return { db, req, tenantId, sql };
}
const integration = (name, fn) => test(name, { skip: !process.env.ARKELA_PGLITE }, fn);

integration('Kontrak, perpanjangan otomatis, kuota habis dan sengketa', async (t) => {
  const { db, sql, tenantId, req } = await setup(t);
  const handlers = require('../src/events/handlers').buildHandlers({ internal: { get: async () => ({}) } });
  const call = (type, data) => db.withTenant(tenantId, (client) => handlers[type]({ type, tenant_id: tenantId, data }, { client }));
  const contract_id = id(),
    student_id = id();
  await call(EVENTS.CONTRACT_CREATED, {
    contract_id,
    branch_id: id(),
    branch_code: 'JKT',
    student_ids: [student_id],
    family_id: id(),
    price_per_session: 100,
    mode: 'online',
    quota_total: 3,
    registration_fee: 0,
    transport_fee: 0,
    transport_billing: 'none',
    status: 'active',
    is_trial: false,
  });
  req.valid = { params: { id: (await sql.query('SELECT id FROM invoices')).rows[0].id }, body: { amount: 300, paid_at: new Date() } };
  await payments.manual({ db }, req);
  const data = { contract_id, students: [{ student_id, attendance: 'present' }] };
  for (let j = 0; j < 3; j++) {
    data.session_id = id();
    await call(EVENTS.SESSION_REPORTED, data);
    await call(EVENTS.SESSION_REPORTED, data);
  }
  assert.equal((await sql.query('SELECT * FROM invoices')).rows.length, 2);
  assert.equal((await sql.query('SELECT * FROM outbox_events WHERE type=$1', [EVENTS.QUOTA_EXHAUSTED])).rows.length, 1);
  await call(EVENTS.ATTENDANCE_DISPUTED, { ...data, student_ids: [student_id] });
  await call(EVENTS.ATTENDANCE_RESOLVED, { ...data, decision: 'approved' });
  assert.equal((await sql.query('SELECT balance FROM quota_balances')).rows[0].balance, 0);
  req.valid.query = { period: undefined };
  const stats = await require('../src/modules/internal/internal.service').revenue({ db }, req);
  assert.equal(Number(stats[0].revenue), 300);
});
const invoice = require('../src/modules/invoices/invoices.service');
const payments = require('../src/modules/payments/payments.service');
const midtrans = require('../src/integrations/midtrans');
test('BIL-26 nominal cicilan dan isi invoice dicetak aman', () => {
  const { invoiceHtml, receiptHtml } = require('../src/documents/billing');
  const html = invoiceHtml({ issue_date: '2026-01-01', due_date: '2026-01-08', subtotal: 200, discount_total: 50, total: 150 }, [
    { description: '<img src=x>', unit_price: 200, amount: 200, quantity: 1 },
  ]);
  assert.ok(html.includes('&lt;img src=x&gt;') && html.includes('Rp150'));
  const receipt = receiptHtml({ paid_at: '2026-01-01', total: 150, amount: 110 });
  assert.ok(receipt.includes('Rp40') && receipt.includes('Rp110') && receipt.includes('Rp150'));
});
integration('Snap Sandbox: tautan masuk outbox, hanya status dan nominal terverifikasi melunasi tagihan', async (t) => {
  const { db, sql, req, tenantId } = await setup(t);
  const old = process.env.ARKELA_SNAP_DEMO_TENANT;
  process.env.ARKELA_SNAP_DEMO_TENANT = tenantId;
  t.after(() => {
    if (old === undefined) delete process.env.ARKELA_SNAP_DEMO_TENANT;
    else process.env.ARKELA_SNAP_DEMO_TENANT = old;
  });
  const url = 'https://app.sandbox.midtrans.com/snap/v4/redirection/demo-123';
  req.valid.body = { branch_id: id(), family_id: id(), due_date: '2030-01-01', quota_sessions: 0 };
  const draft = await invoice.create({ db }, req);
  req.valid.params = { id: draft.id };
  req.valid.body = { quantity: 1, unit_price: 50000, type: 'package', description: 'Uji' };
  await invoice.item({ db }, req);
  req.valid.body = { branch_code: 'DEMO' };
  const order_id = draft.id + '-1';
  t.mock.method(midtrans, 'createSnapTransaction', async (details) => {
    assert.deepEqual(details, { order_id, gross_amount: 50000 });
    return { token: 'contoh', redirect_url: url };
  });
  await invoice.issue({ db }, req);
  const issued = await sql.query('SELECT payload FROM outbox_events WHERE type=$1', [EVENTS.INVOICE_ISSUED]);
  assert.equal(issued.rows[0].payload.data.pay_url, url);
  let result = { status_code: '404' };
  t.mock.method(midtrans, 'getStatus', async () => result);
  const check = () => payments.reconcile(db, tenantId, order_id);
  assert.equal(await check(), 'pending');
  result = { order_id, gross_amount: '50000.00', transaction_status: 'pending' };
  assert.equal(await check(), 'pending');
  result.transaction_status = 'settlement';
  result.gross_amount = '1.00';
  await assert.rejects(check(), { code: 'CONFLICT' });
  assert.equal((await invoice.detail({ db }, req)).status, 'issued');
  result.gross_amount = '50000.00';
  assert.equal(await check(), 'paid');
  assert.equal(await check(), 'paid');
  assert.equal((await invoice.detail({ db }, req)).status, 'paid');
  assert.equal((await sql.query('SELECT * FROM receipts')).rows.length, 1);
  const paid = await sql.query('SELECT payload FROM outbox_events WHERE type=$1', [EVENTS.INVOICE_PAID]);
  assert.equal(paid.rows.length, 1);
  assert.ok(paid.rows[0].payload.data.receipt_id);
});
test('Tanda tangan Midtrans mengikat nominal', () => {
  const b = { order_id: 'a', gross_amount: '100.00', status_code: '200' };
  const old = process.env.MIDTRANS_SIGNATURE_SECRET_KEY;
  try {
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY = 'test';
    b.signature_key = require('node:crypto').createHash('sha512').update('a200100.00test').digest('hex');
    assert.ok(midtrans.verifySignature(b));
    assert.ok(!midtrans.verifySignature({ ...b, gross_amount: '200.00' }));
  } finally {
    if (old === undefined) delete process.env.MIDTRANS_SIGNATURE_SECRET_KEY;
    else process.env.MIDTRANS_SIGNATURE_SECRET_KEY = old;
  }
});
integration('BIL-23 invoice bulanan memiliki guard idempotensi per tenant dan kontrak', async (t) => {
  const { sql, tenantId } = await setup(t);
  const contract = id();
  await sql.query(
    `INSERT INTO invoices(id,tenant_id,branch_id,number,family_id,contract_id,trigger,status,issue_date,due_date,subtotal,total,quota_sessions,monthly_key)
     VALUES($1,$2,$3,'INV/TEST/2026/12/00001',$4,$5,'monthly','issued','2026-12-01','2026-12-08',100,100,1,'2026-12')`,
    [id(), tenantId, id(), id(), contract],
  );
  await assert.rejects(
    sql.query(
      `INSERT INTO invoices(id,tenant_id,branch_id,family_id,contract_id,trigger,status,issue_date,due_date,subtotal,total,quota_sessions,monthly_key)
       VALUES($1,$2,$3,$4,$5,'monthly','issued','2026-12-01','2026-12-08',100,100,1,'2026-12')`,
      [id(), tenantId, id(), id(), contract],
    ),
  );
});
integration('Cicilan, isolasi tenant dan callback ganda', async (t) => {
  const { db, sql, req, tenantId } = await setup(t);
  const deps = { db };
  const [branch, family, contract, student] = [id(), id(), id(), id()];
  await sql.query(
    `INSERT INTO billing_contracts(contract_id,tenant_id,branch_id,branch_code,family_id,student_ids,mode,price_per_session,transport_billing,quota_total,status) VALUES($1,$2,$3,'BDG',$4,ARRAY[$5::uuid],'online',100,'none',2,'active')`,
    [contract, tenantId, branch, family, student],
  );
  req.valid.body = { branch_id: branch, family_id: family, contract_id: contract, due_date: '2030-01-01', quota_sessions: 2 };
  const draft = await invoice.create(deps, req);
  req.valid.params = { id: draft.id };
  await assert.rejects(invoice.detail(deps, { ...req, tenantId: id() }), { code: 'NOT_FOUND' });
  req.valid.body = { quantity: 2, unit_price: 100, type: 'package', description: 'Kelas' };
  await invoice.item(deps, req);
  const issued = await invoice.issue(deps, req);
  assert.match(issued.number, /^INV\/BDG\/\d{4}\/\d{2}\/00001$/);
  req.valid.body = { amount: 50, paid_at: new Date() };
  await payments.manual(deps, req);
  assert.equal((await sql.query('SELECT * FROM quota_ledgers')).rows.length, 0);
  t.mock.method(midtrans, 'createSnapTransaction', async () => ({ token: 'test', redirect_url: 'https://app.sandbox.midtrans.com/test' }));
  const { order_id } = await payments.intent(deps, req);
  t.mock.method(midtrans, 'getStatus', async () => ({ order_id, gross_amount: '150.00', transaction_status: 'settlement' }));
  for (let j = 0; j < 2; j++) await payments.reconcile(db, tenantId, order_id);
  const paid = await invoice.detail(deps, req);
  assert.equal(paid.status, 'paid');
  assert.equal(paid.payments.length, 2);
  assert.deepEqual((await sql.query('SELECT delta,balance_after FROM quota_ledgers')).rows, [{ delta: 2, balance_after: 2 }]);
  assert.equal((await sql.query('SELECT * FROM outbox_events WHERE type=$1', [EVENTS.INVOICE_PAID])).rows.length, 1);
});
