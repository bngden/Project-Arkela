'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, validate } = require('@arkela/common');
const controller = require('./internal.controller');

/**
 * Rute modul "internal" — Billing & Payment Service.
 * Spesifikasi tiap endpoint: task/08-billing-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./internal.schemas.js. Jangan ubah path.
 */
module.exports = function internalRoutes(deps) {
  const r = Router();
  const schema = require('./internal.schemas');
  // BIL-13 — Pendapatan, piutang, invoice jatuh tempo per cabang
  r.get(
    '/internal/stats/revenue',
    authenticate(),
    requireService(SERVICE_SCOPES.REPORTS_READ),
    requireTenant(),
    validate(schema.revenue),
    controller.revenue(deps),
  );
  // BIL-14 — Siswa dengan kuota kritis per cabang
  r.get(
    '/internal/stats/quota',
    authenticate(),
    requireService(SERVICE_SCOPES.REPORTS_READ),
    requireTenant(),
    validate(schema.quota),
    controller.quota(deps),
  );
  // BIL-15 — Sisa kuota hasil impor Excel (reason migration)
  r.post(
    '/internal/quota/migrations',
    authenticate(),
    requireService(SERVICE_SCOPES.INTERNAL),
    requireTenant(),
    validate(schema.migrate),
    controller.migrate(deps),
  );
  return r;
};
