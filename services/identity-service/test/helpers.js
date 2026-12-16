'use strict';

const crypto = require('node:crypto');
const { createServiceApp, createLogger, signJwt, uuidv7, sha256 } = require('@arkela/common');
const { configureAuth } = require('@arkela/common');
const { ROLES, TOKEN_TYPES, SERVICE_SCOPES } = require('@arkela/contracts');
const { buildRouter } = require('../src/routes');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const JWT = { issuer: 'test-issuer', audience: 'test-audience' };
const KID = 'test-kid';

configureAuth({ ...{ jwksUrl: 'http://unused' }, ...JWT, getKey: async () => publicKey });

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';

/**
 * db tiruan: setiap client.query(sql, params) dicatat di `calls` dan dijawab oleh handler(sql, params).
 * handler mengembalikan array baris (atau { rows, rowCount }); default [].
 * Transaksi dianggap commit bila fn selesai, rollback (dicatat) bila melempar.
 */
function makeDb(handler = () => []) {
  const calls = [];
  const state = { commits: 0, rollbacks: 0 };
  const client = {
    query: async (sql, params = []) => {
      calls.push({ sql: String(sql).replace(/\s+/g, ' ').trim(), params });
      const out = await handler(String(sql), params);
      if (out && out.rows) return { rows: out.rows, rowCount: out.rowCount ?? out.rows.length };
      const rows = out || [];
      return { rows, rowCount: rows.length };
    },
  };
  const run = async (fn) => {
    try {
      const r = await fn(client);
      state.commits += 1;
      return r;
    } catch (err) {
      state.rollbacks += 1;
      throw err;
    }
  };
  return {
    calls,
    state,
    query: client.query,
    withTransaction: run,
    withTenant: (tenantId, fn) => {
      if (!tenantId) throw new Error('withTenant() membutuhkan tenantId');
      calls.push({ sql: `-- withTenant ${tenantId}`, params: [] });
      return run(fn);
    },
    withSystem: run,
    ping: async () => true,
  };
}

function makeApp({ db = makeDb(), redis, logger, internal } = {}) {
  const config = { key: 'identity', jwt: { ...JWT }, redisUrl: 'redis://unused' };
  const keys = { privateKey, kid: KID, jwks: { keys: [] } };
  const log = logger || createLogger({ service: 'identity-test', level: 'silent' });
  const redisFake = redis || makeRedis();
  const router = buildRouter({ config, logger: log, db, keys, redis: redisFake, internal });
  return { app: createServiceApp({ config, logger: log, db, router }), db, redis: redisFake };
}

function makeRedis() {
  const store = new Map();
  return { store, set: async (k, v) => { store.set(k, v); return 'OK'; }, get: async (k) => store.get(k) ?? null };
}

function userToken({ userId = uuidv7(), tenantId = TENANT_A, roles = [ROLES.OWNER], perms = [], bids = [] } = {}) {
  return signJwt(
    { sub: userId, tid: tenantId, roles, perms, bids, tv: 1, jti: uuidv7(), typ: TOKEN_TYPES.USER },
    { privateKey, kid: KID, ...JWT },
  );
}

function serviceToken(scope = SERVICE_SCOPES.INTERNAL, sub = 'tenant') {
  return signJwt({ sub, typ: TOKEN_TYPES.SERVICE, scope, jti: uuidv7() }, { privateKey, kid: KID, ...JWT });
}

module.exports = { sha256, makeApp, makeDb, makeRedis, userToken, serviceToken, TENANT_A, TENANT_B, ROLES };
