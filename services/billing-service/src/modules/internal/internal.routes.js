'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./internal.controller');

/**
 * Rute modul "internal" — Billing & Payment Service.
 * Spesifikasi tiap endpoint: task/08-billing-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./internal.schemas.js. Jangan ubah path.
 */
module.exports = function internalRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // BIL-13 — Pendapatan, piutang, invoice jatuh tempo per cabang
  r.get('/internal/stats/revenue', authenticate(), requireService(SERVICE_SCOPES.REPORTS_READ), requireTenant(), notImplemented('BIL-13'));
  // BIL-14 — Siswa dengan kuota kritis per cabang
  r.get('/internal/stats/quota', authenticate(), requireService(SERVICE_SCOPES.REPORTS_READ), requireTenant(), notImplemented('BIL-14'));
  // BIL-15 — Sisa kuota hasil impor Excel (reason migration)
  r.post('/internal/quota/migrations', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('BIL-15'));
  return r;
};
