'use strict';

const { Pool } = require('pg');

/**
 * Akses database standar. SETIAP service hanya terhubung ke database miliknya.
 *
 *  db.query(sql, params)                 -> kueri tanpa konteks tenant (tabel non-RLS)
 *  db.withTenant(tenantId, fn)           -> transaksi + SET LOCAL app.current_tenant (RLS aktif)
 *  db.withTransaction(fn)                -> transaksi tanpa tenant (tabel platform/outbox)
 *  db.withSystem(fn)                     -> transaksi lintas tenant (HANYA untuk job/cron & relay)
 *
 * fn menerima `client` (pg PoolClient). Selalu kirim `client` yang sama ke
 * repository dan enqueueEvent() agar data + event tersimpan dalam satu transaksi.
 */
function createDb(connectionString, { logger, max = 10 } = {}) {
  const pool = new Pool({ connectionString, max, idleTimeoutMillis: 30_000 });
  pool.on('error', (err) => logger && logger.error({ err }, 'pg pool error'));

  async function withTransaction(fn, setup) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (setup) await setup(client);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  return {
    pool,
    query: (text, params) => pool.query(text, params),
    withTransaction: (fn) => withTransaction(fn),
    withTenant(tenantId, fn) {
      if (!tenantId) throw new Error('withTenant() membutuhkan tenantId');
      return withTransaction(fn, (c) => c.query("SELECT set_config('app.current_tenant', $1, true)", [tenantId]));
    },
    withSystem(fn) {
      return withTransaction(fn, (c) => c.query("SELECT set_config('app.bypass_rls', 'on', true)"));
    },
    async ping() {
      await pool.query('SELECT 1');
      return true;
    },
    close: () => pool.end(),
  };
}

module.exports = { createDb };
