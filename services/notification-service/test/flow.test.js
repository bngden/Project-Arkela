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
const { familyHandler } = require('../src/events/family');
test('Webhook palsu ditolak', async () => {
  const service = require('../src/modules/webhooks/webhooks.service');
  await assert.rejects(service.receive({}, { rawBody: Buffer.from('{}'), get: () => 'sha256=fake' }), {
    code: 'INVALID_SIGNATURE',
    status: 401,
  });
});
integration('Dua siswa satu nomor, pengiriman ulang event tidak menggandakan pesan', async (t) => {
  const { sql, tenantId, req } = await setup(t);
  const handler = familyHandler({
    internal: {
      get: async (target) =>
        target === 'contract' ? { family_id: id() } : { parent_user_id: req.auth.userId, phone: '62000', whatsapp_opt_in: true },
    },
  });
  const event = {
    type: EVENTS.SESSION_REPORTED,
    event_id: id(),
    tenant_id: tenantId,
    data: { contract_id: id(), starts_at: '2026-01-01', students: [{ student_id: id() }, { student_id: id() }] },
  };
  await handler(event, { client: sql });
  await handler(event, { client: sql });
  assert.equal((await sql.query('SELECT * FROM outbound_messages')).rows.length, 2);
});
integration('Laporan tetap tersedia saat satu sumber gagal', async (t) => {
  const { db, req } = await setup(t);
  req.valid.query = { period: '2026-02' };
  const branch_id = id();
  const internal = {
    get: async (target) => {
      if (target === 'billing') throw new Error('Uji gagal');
      return [{ branch_id }];
    },
  };
  const summary = await require('../src/modules/reports/reports.service').summary({ db, internal }, req);
  assert.deepEqual(summary.incomplete_sources, ['billing']);
  assert.equal(summary.data.length, 1);
});
const inbox = require('../src/modules/notifications/notifications.service');
integration('Kotak masuk dibatasi pengguna dan tenant', async (t) => {
  const { db, sql, tenantId, req } = await setup(t);
  const n = id();
  await sql.query("INSERT INTO notifications(id,tenant_id,user_id,title,body) VALUES($1,$2,$3,'A','B')", [n, tenantId, req.auth.userId]);
  req.valid = { params: { id: n }, query: { limit: 10 } };
  assert.equal((await inbox.list({ db }, req)).data.length, 1);
  assert.ok((await inbox.read({ db }, req)).read_at);
  for (const other of [
    { ...req, tenantId: id() },
    { ...req, auth: { userId: id() } },
  ]) {
    assert.equal((await inbox.list({ db }, other)).data.length, 0);
    await assert.rejects(inbox.read({ db }, other), { code: 'NOT_FOUND' });
  }
});
