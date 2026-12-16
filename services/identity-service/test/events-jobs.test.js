'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EVENTS } = require('@arkela/contracts');
const { createLogger } = require('@arkela/common');
const { makeDb, makeRedis, TENANT_A, TENANT_B } = require('./helpers');
const { buildHandlers } = require('../src/events/handlers');
const { buildJobs, purgeExpiredTokens } = require('../src/jobs');

const logger = createLogger({ service: 'identity-ev-test', level: 'silent' });
const U1 = '11111111-aaaa-4aaa-8aaa-111111111111';
const U2 = '22222222-aaaa-4aaa-8aaa-222222222222';

function setup({ rows = [], redis = makeRedis() } = {}) {
  const db = makeDb((sql) => (sql.includes('RETURNING') ? rows : []));
  const handlers = buildHandlers({ config: { redisUrl: 'x' }, logger, redis });
  return { db, redis, handlers };
}
const ev = (type, data, tenantId = TENANT_A) => ({ event_id: 'e1', type, tenant_id: tenantId, data });
const run = (handler, event, db) => db.withTenant(event.tenant_id, (client) => handler(event, { client, logger }));

test('IDN-17: tenant suspended/terminated -> token_version semua user tenant naik + Redis', async () => {
  for (const to of ['suspended', 'terminated']) {
    const { db, redis, handlers } = setup({ rows: [{ id: U1, token_version: 3 }, { id: U2, token_version: 8 }] });
    await run(handlers[EVENTS.TENANT_STATUS_CHANGED], ev(EVENTS.TENANT_STATUS_CHANGED, { tenant_id: TENANT_A, from: 'past_due', to }), db);
    const upd = db.calls.find((c) => c.sql.includes('UPDATE users SET token_version'));
    assert.deepEqual(upd.params, [TENANT_A], 'dibatasi tenant event');
    assert.equal(redis.store.get(`tv:${U1}`), '3');
    assert.equal(redis.store.get(`tv:${U2}`), '8');
  }
});

test('IDN-17: kembali active / status lain tidak melakukan apa pun', async () => {
  for (const to of ['active', 'past_due', 'trial']) {
    const { db, redis, handlers } = setup({ rows: [{ id: U1, token_version: 3 }] });
    await run(handlers[EVENTS.TENANT_STATUS_CHANGED], ev(EVENTS.TENANT_STATUS_CHANGED, { tenant_id: TENANT_A, from: 'suspended', to }), db);
    assert.equal(db.calls.filter((c) => c.sql.includes('UPDATE')).length, 0);
    assert.equal(redis.store.size, 0);
  }
});

test('IDN-17: Redis gagal -> handler melempar (transaksi batal, event dicoba ulang broker)', async () => {
  const broken = { get: async () => { throw new Error('down'); }, set: async () => { throw new Error('down'); } };
  const { db, handlers } = setup({ rows: [{ id: U1, token_version: 3 }], redis: broken });
  await assert.rejects(run(handlers[EVENTS.TENANT_STATUS_CHANGED], ev(EVENTS.TENANT_STATUS_CHANGED, { tenant_id: TENANT_A, from: 'past_due', to: 'suspended' }), db), /down/);
  assert.equal(db.state.rollbacks, 1);
});

test('IDN-18: tentor blocked/archived -> user dinonaktifkan, refresh token dicabut, token_version naik + Redis', async () => {
  for (const to of ['blocked', 'archived']) {
    const { db, redis, handlers } = setup({ rows: [{ id: U1, token_version: 5 }] });
    await run(handlers[EVENTS.TUTOR_STATUS_CHANGED], ev(EVENTS.TUTOR_STATUS_CHANGED, { tutor_id: U2, user_id: U1, from: 'approved', to }), db);
    const upd = db.calls.find((c) => c.sql.includes("SET status = 'deactivated'"));
    assert.deepEqual(upd.params, [U1, TENANT_A], 'dibatasi tenant event (isolasi)');
    assert.ok(db.calls.some((c) => c.sql.startsWith('UPDATE refresh_tokens SET revoked_at')));
    assert.equal(redis.store.get(`tv:${U1}`), '5');
  }
});

test('IDN-18: status lain, tanpa user_id, atau user tenant lain -> dilewati tanpa efek', async () => {
  const a = setup({ rows: [{ id: U1, token_version: 5 }] });
  await run(a.handlers[EVENTS.TUTOR_STATUS_CHANGED], ev(EVENTS.TUTOR_STATUS_CHANGED, { tutor_id: U2, user_id: U1, from: 'approved', to: 'suspended' }), a.db);
  await run(a.handlers[EVENTS.TUTOR_STATUS_CHANGED], ev(EVENTS.TUTOR_STATUS_CHANGED, { tutor_id: U2, user_id: null, from: 'approved', to: 'blocked' }), a.db);
  assert.equal(a.db.calls.filter((c) => !c.sql.startsWith('--')).length, 0);
  const b = setup({ rows: [] }); // UPDATE ... WHERE tenant_id tidak menemukan baris
  await run(b.handlers[EVENTS.TUTOR_STATUS_CHANGED], ev(EVENTS.TUTOR_STATUS_CHANGED, { tutor_id: U2, user_id: U1, from: 'approved', to: 'blocked' }, TENANT_B), b.db);
  assert.ok(!b.db.calls.some((c) => c.sql.startsWith('UPDATE refresh_tokens')));
  assert.equal(b.redis.store.size, 0);
});

test('IDN-19: purge menghapus OTP/magic link > 7 hari dan refresh token > 30 hari', async () => {
  const db = makeDb(() => ({ rows: [], rowCount: 2 }));
  const summary = await purgeExpiredTokens({ db, logger });
  assert.deepEqual(summary, { otp_codes: 2, magic_link_tokens: 2, refresh_tokens: 2 });
  const sqls = db.calls.map((c) => c.sql);
  assert.ok(sqls.some((s) => s.includes('FROM otp_codes') && s.includes("interval '7 days'")));
  assert.ok(sqls.some((s) => s.includes('FROM magic_link_tokens') && s.includes("interval '7 days'")));
  assert.ok(sqls.some((s) => s.includes('FROM refresh_tokens') && s.includes("interval '30 days'")));
});

test('IDN-19: job terdaftar, aktif, interval 1 jam', () => {
  const [job] = buildJobs({});
  assert.deepEqual([job.name, job.taskId, job.everyMs], ['purge-expired-tokens', 'IDN-19', 3600000]);
  assert.ok(!job.run.notImplemented);
});
