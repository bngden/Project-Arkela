'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./internal.controller');

/**
 * Rute modul "internal" — Payroll Service.
 * Spesifikasi tiap endpoint: task/09-payroll-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./internal.schemas.js. Jangan ubah path.
 */
module.exports = function internalRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // PAY-10 — Biaya honor & transport per cabang/periode (laporan)
  r.get('/internal/stats/payroll', authenticate(), requireService(SERVICE_SCOPES.REPORTS_READ), requireTenant(), notImplemented('PAY-10'));
  return r;
};
