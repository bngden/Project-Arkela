'use strict';

const { sha256 } = require('../../ids');
const { AppError, errors } = require('../../errors');
const { asyncHandler } = require('./asyncHandler');

const NO_TENANT = '00000000-0000-0000-0000-000000000000';

/**
 * Header Idempotency-Key untuk operasi tulis kritis (SRS Bab 10.3 butir 5).
 * Respons 2xx/4xx disimpan 24 jam; permintaan ulang dengan kunci + isi sama
 * dijawab dengan respons tersimpan. Butuh tabel idempotency_keys (migrasi 001).
 */
function idempotent({ required = true } = {}) {
  return asyncHandler(async (req, res, next) => {
    const key = req.get('Idempotency-Key');
    if (!key) {
      if (required) throw errors.badRequest('Header Idempotency-Key wajib diisi.');
      return next();
    }
    const { db, logger } = req.app.locals;
    const tenant = req.tenantId || NO_TENANT;
    const hash = sha256(`${req.method} ${req.originalUrl} ${JSON.stringify(req.body || {})}`);
    const ins = await db.query(
      `INSERT INTO idempotency_keys (tenant_id, key, request_hash) VALUES ($1, $2, $3)
       ON CONFLICT (tenant_id, key) DO NOTHING`,
      [tenant, key, hash],
    );
    if (ins.rowCount === 0) {
      const { rows } = await db.query('SELECT request_hash, status_code, response_body FROM idempotency_keys WHERE tenant_id = $1 AND key = $2', [tenant, key]);
      const row = rows[0];
      if (row.request_hash !== hash) throw new AppError('IDEMPOTENCY_CONFLICT');
      if (row.status_code === null) throw new AppError('IDEMPOTENCY_IN_PROGRESS');
      res.set('Idempotent-Replayed', 'true');
      return res.status(row.status_code).json(row.response_body);
    }
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      const sql = res.statusCode >= 500
        ? db.query('DELETE FROM idempotency_keys WHERE tenant_id = $1 AND key = $2', [tenant, key])
        : db.query('UPDATE idempotency_keys SET status_code = $3, response_body = $4 WHERE tenant_id = $1 AND key = $2', [tenant, key, res.statusCode, JSON.stringify(body === undefined ? null : body)]);
      sql.catch((err) => logger.error({ err }, 'gagal menyimpan hasil idempotensi'));
      return originalJson(body);
    };
    next();
  });
}

module.exports = { idempotent };
