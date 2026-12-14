'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, validate } = require('@arkela/common');
const controller = require('./internal.controller');

/**
 * Rute modul "internal" — Payroll Service.
 * Spesifikasi tiap endpoint: task/09-payroll-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./internal.schemas.js. Jangan ubah path.
 */
module.exports = function internalRoutes(deps) {
  const r = Router();
  const schema = require('./internal.schemas');
  // PAY-10 — Biaya honor & transport per cabang/periode (laporan)
  r.get(
    '/internal/stats/payroll',
    authenticate(),
    requireService(SERVICE_SCOPES.REPORTS_READ),
    requireTenant(),
    validate(schema.payroll),
    controller.payroll(deps),
  );
  return r;
};
