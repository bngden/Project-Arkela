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
const handlers = require('../src/events/handlers').buildHandlers({});
integration('Honor substitusi unik, tarif historis dan sengketa', async (t) => {
  const { sql, tenantId, db, req } = await setup(t);
  const call = (type, data) => handlers[type]({ tenant_id: tenantId, data }, { client: sql });
  const contract_id = id();
  await call(EVENTS.CONTRACT_CREATED, {
    contract_id,
    start_date: '2026-01-01',
    mode: 'home_visit',
    transport_billing: 'both',
    transport_fee: 20,
    tutor_fee_per_session: 100,
  });
  await call(EVENTS.CONTRACT_UPDATED, { contract_id, effective_from: '2026-03-01', changes: { tutor_fee_per_session: 200 } });
  const session = {
    contract_id,
    session_id: id(),
    branch_id: id(),
    tutor_id: id(),
    starts_at: '2026-02-01',
    actual_duration_min: 60,
    mode: 'home_visit',
    is_substitution: true,
  };
  for (let j = 0; j < 2; j++) await call(EVENTS.SESSION_REPORTED, session);
  const items = async () => (await sql.query('SELECT tutor_id,fee_amount::int,transport_amount::int,status FROM payroll_items')).rows;
  assert.deepEqual(await items(), [{ tutor_id: session.tutor_id, fee_amount: 100, transport_amount: 20, status: 'pending' }]);
  await call(EVENTS.ATTENDANCE_DISPUTED, session);
  assert.equal((await items())[0].status, 'on_hold');
  await call(EVENTS.ATTENDANCE_RESOLVED, { ...session, decision: 'approved' });
  assert.equal((await items())[0].status, 'pending');
  const periods = require('../src/modules/periods/periods.service');
  const period = id();
  await sql.query("INSERT INTO payroll_periods(id,tenant_id,period_start,period_end) VALUES($1,$2,'2026-02-01','2026-02-28')", [
    period,
    tenantId,
  ]);
  req.valid.params = { id: period };
  await periods.close({ db }, req);
  await call(EVENTS.ATTENDANCE_DISPUTED, session);
  assert.equal(Number((await periods.detail({ db }, req)).payrolls[0].total_amount), 0);
  await call(EVENTS.ATTENDANCE_RESOLVED, { ...session, decision: 'approved' });
  const [r] = await periods.close({ db }, req);
  assert.equal(Number(r.total_amount), 120);
  req.valid.params.id = r.id;
  req.valid.body = { type: 'bonus', amount: 20, reason: 'Bonus' };
  assert.equal(Number((await periods.adjust({ db }, req)).total_amount), 140);
  req.valid.params.id = period;
  await periods.approve({ db }, req);
  await periods.transfer({ db }, req);
  req.valid.params.id = r.id;
  await assert.rejects(periods.adjust({ db }, req), { code: 'INVALID_STATE_TRANSITION' });
  const { download } = require('../src/modules/tutor/tutor.service');
  const deps = {
    db,
    config: { storage: { endpoint: 'https://storage.example.org', bucket: 'arkela', accessKey: 'example', secretKey: 'dummy' } },
    internal: { get: async () => ({ user_id: req.auth.userId }) },
  };
  await assert.rejects(download(deps, req), { code: 'CONFLICT' });
  await sql.query('UPDATE payrolls SET slip_pdf_key=$1 WHERE id=$2', ['tenants/' + tenantId + '/payslips/' + r.id + '.pdf', r.id]);
  const link = await download(deps, req);
  assert.equal(new URL(link.url).searchParams.get('X-Amz-Expires'), '900');
  await assert.rejects(download(deps, { ...req, tenantId: id() }), { code: 'NOT_FOUND' });
  await assert.rejects(download(deps, { ...req, auth: { userId: id() } }), { code: 'NOT_FOUND' });
});
test('PAY-17 menyamarkan rekening dan meloloskan teks HTML sebagai teks biasa', () => {
  const { slipHtml } = require('../src/documents/payroll');
  const html = slipHtml(
    {
      period_start: '2026-01-01',
      period_end: '2026-01-31',
      approved_at: '2026-02-01',
      base_amount: 100,
      transport_amount: 10,
      bonus_amount: 0,
      deduction_amount: 0,
      total_amount: 110,
      total_sessions: 1,
    },
    [],
    [],
    { full_name: '<script>Demo</script>', bank_account_masked: '123456789012' },
  );
  assert.ok(html.includes('&lt;script&gt;') && html.includes('9012') && !html.includes('123456789012'));
});
