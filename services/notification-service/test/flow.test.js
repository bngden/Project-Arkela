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
integration('NTF-28 memisahkan slip tentor dari keluarga dengan ID sama', async (t) => {
  const { sql, tenantId } = await setup(t);
  const tutor = id(),
    user = id(),
    payroll = id();
  await sql.query(
    "INSERT INTO telegram_links(tenant_id,subject_id,user_id,chat_id,bot_id,subject_type) VALUES($1,$2,$3,101,123,'family'),($1,$2,$3,202,123,'tutor')",
    [tenantId, tutor, user],
  );
  const handler = require('../src/events/payroll').approved({ internal: { get: async () => ({ user_id: user }) } });
  const event = { event_id: id(), tenant_id: tenantId, data: { tutor_ids: [tutor], payroll_ids: [payroll] } };
  for (let i = 0; i < 2; i++) await handler(event, { client: sql });
  const { rows } = await sql.query("SELECT recipient,variables->>'document_id' AS file FROM outbound_messages");
  assert.deepEqual(rows, [{ recipient: '202', file: payroll }]);
});
integration('NTF-24..26 dan NTF-29 membatasi Telegram ke keluarga, tenant dan bot yang terhubung', async (t) => {
  const { tenantId, req, sql, db } = await setup(t);
  const family = id(),
    user = req.auth.userId;
  const { dispatch } = require('../src/dispatch');
  const sent = [];
  db.withSystem = (fn) => sql.transaction(fn);
  const bot = { id: '123', api: { send: async (chat, text) => sent.push({ chat, text }) } };
  const run = () => dispatch({ db, getTelegramBot: async () => bot });
  const handler = familyHandler({ internal: { get: async () => ({ parent_user_id: user }) } });
  await sql.query('INSERT INTO telegram_links(tenant_id,subject_id,user_id,chat_id,bot_id) VALUES($1,$2,$3,789,123)', [
    tenantId,
    family,
    user,
  ]);
  const data = { family_id: family, number: 'INV/TEST', due_date: '2030-01-01', total: 50000 };
  const event = { tenant_id: tenantId, event_id: id(), type: EVENTS.INVOICE_ISSUED, data };
  await handler({ ...event, tenant_id: id(), event_id: id() }, { client: sql });
  await handler({ ...event, data: { ...data, family_id: id() }, event_id: id() }, { client: sql });
  await run();
  assert.equal(sent.length, 0);
  for (const type of [EVENTS.INVOICE_ISSUED, EVENTS.INVOICE_OVERDUE, EVENTS.INVOICE_PAID]) {
    const e = { ...event, type, event_id: id(), data: { ...data, days_overdue: 3 } };
    await handler(e, { client: sql });
    await handler(e, { client: sql });
  }
  bot.id = '456';
  await run();
  assert.equal(sent.length, 0);
  bot.id = '123';
  await run();
  await run();
  assert.equal(sent.length, 3);
  assert.ok(sent.every((m) => m.chat === '789'));
  assert.match(sent[0].text, /Rp50.000/);
  assert.match(sent[1].text, /Terlambat 3 hari/);
  assert.match(sent[2].text, /LUNAS/);
  await handler({ ...event, event_id: id() }, { client: sql });
  await sql.query('UPDATE telegram_links SET chat_id=111');
  await run();
  assert.equal(sent.length, 3);
});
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

integration('Broadcast, tiket, dan ekspor laporan bekerja dalam tenant', async (t) => {
  const { db, req, sql, tenantId } = await setup(t);
  const broadcast = require('../src/modules/broadcasts/broadcasts.service');
  req.valid.body = {
    template_code: 'N-05',
    category: 'utility',
    segment: { recipients: ['628111111111'] },
  };
  const created = await broadcast.create({ db }, req);
  assert.equal(created.status, 'done');
  assert.equal((await sql.query('SELECT count(*)::int AS n FROM outbound_messages')).rows[0].n, 1);
  const report = await broadcast.report({ db }, req.valid.params ? req : { ...req, valid: { params: { id: created.id } } });
  assert.equal(report.data.length, 1);

  const tickets = require('../src/modules/tickets/tickets.service');
  req.valid.body = { category: 'billing', subject: 'Tagihan perlu diperiksa' };
  const ticket = await tickets.create({ db }, req);
  req.valid.params = { id: ticket.id };
  req.valid.body = { body: 'Mohon cek nominal tagihan.' };
  await tickets.message({ db }, req);
  req.valid.body = { status: 'in_progress', assigned_to: req.auth.userId };
  const assigned = await tickets.update({ db }, req);
  assert.equal(assigned.status, 'in_progress');

  const reports = require('../src/modules/reports/reports.service');
  req.valid.body = { report_type: 'operational', period: '2026-12', format: 'xlsx' };
  const exportRow = await reports.exportCreate({ db, config: { storage: {} } }, req);
  assert.equal(exportRow.status, 'queued');
  req.valid.params = { id: exportRow.id };
  const status = await reports.exportGet({ db, config: { storage: {} } }, req);
  assert.equal(status.status, 'queued');
  assert.equal((await sql.query('SELECT count(*)::int AS n FROM tickets')).rows[0].n, 1);
  assert.equal((await sql.query('SELECT tenant_id FROM tickets')).rows[0].tenant_id, tenantId);
});
integration('isi notifikasi keluarga berupa kalimat, parameter WhatsApp tetap mentah', async (t) => {
  const { sql, tenantId } = await setup(t);
  const user = id();
  const contact = { parent_user_id: user, whatsapp_number: '628120000000', whatsapp_opt_in: true };
  const handler = familyHandler({ internal: { get: async () => contact } });
  const data = { family_id: id(), number: 'INV/1', total: 50000, due_date: '2027-01-10', pay_url: '/pay/rahasia' };
  await handler({ tenant_id: tenantId, event_id: id(), type: EVENTS.INVOICE_ISSUED, data }, { client: sql });
  const { rows: [note] } = await sql.query('SELECT body FROM notifications WHERE user_id=$1', [user]);
  assert.equal(note.body, 'Tagihan INV/1 sebesar Rp 50.000, jatuh tempo 10 Jan 2027.');
  const { rows: [wa] } = await sql.query('SELECT variables FROM outbound_messages');
  assert.deepEqual(wa.variables.components[0].parameters.map((p) => p.text), ['INV/1', '50000', '2027-01-10', '/pay/rahasia']);
});
