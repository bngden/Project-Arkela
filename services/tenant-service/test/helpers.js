'use strict';

const crypto = require('node:crypto');
const { createServiceApp, createLogger, signJwt, uuidv7, configureAuth } = require('@arkela/common');
const { TOKEN_TYPES, SERVICE_SCOPES, ROLES } = require('@arkela/contracts');
const { buildRouter } = require('../src/routes');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const JWT = { issuer: 'test-issuer', audience: 'test-audience' };
const KID = 'test-kid';

configureAuth({ jwksUrl: 'http://unused', ...JWT, getKey: async () => publicKey });

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const BRANCH_1 = '33333333-3333-4333-8333-333333333331';
const BRANCH_2 = '33333333-3333-4333-8333-333333333332';

/**
 * db tiruan: setiap client.query(sql, params) dicatat di `calls` dan dijawab oleh handler(sql, params).
 * handler mengembalikan array baris (atau { rows, rowCount, error }); default [].
 */
function makeDb(handler = () => []) {
  const calls = [];
  const state = { commits: 0, rollbacks: 0, tenants: [] };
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
      state.tenants.push(tenantId);
      return run(fn);
    },
    withSystem: run,
    ping: async () => true,
  };
}

function makeApp({ db = makeDb(), internal } = {}) {
  const config = { key: 'tenant', jwt: { ...JWT } };
  const logger = createLogger({ service: 'tenant-test', level: 'silent' });
  const router = buildRouter({ config, logger, db, internal });
  return { app: createServiceApp({ config, logger, db, router }), db };
}

function userToken({ userId = uuidv7(), tenantId = TENANT_A, roles = [ROLES.OWNER], perms = [], bids = [] } = {}) {
  return signJwt(
    { sub: userId, tid: tenantId, roles, perms, bids, tv: 1, jti: uuidv7(), typ: TOKEN_TYPES.USER },
    { privateKey, kid: KID, ...JWT },
  );
}

function serviceToken(scope = SERVICE_SCOPES.INTERNAL, sub = 'scheduling') {
  return signJwt({ sub, typ: TOKEN_TYPES.SERVICE, scope, jti: uuidv7() }, { privateKey, kid: KID, ...JWT });
}

module.exports = { makeApp, makeDb, userToken, serviceToken, TENANT_A, TENANT_B, BRANCH_1, BRANCH_2, ROLES, SERVICE_SCOPES };
