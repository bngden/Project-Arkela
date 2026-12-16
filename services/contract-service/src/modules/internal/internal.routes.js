'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, validate } = require('@arkela/common');
const schemas = require('./internal.schemas');
const { buildController } = require('./internal.controller');

/**
 * Rute modul "internal" — CRM & Contract Service.
 * Spesifikasi tiap endpoint: task/05-contract-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./internal.schemas.js. Jangan ubah path.
 */
module.exports = function internalRoutes(deps) {
  const r = Router();
  const controller = buildController(deps);
  // CRM-12 — Data kontrak lengkap untuk service lain
  r.get('/internal/contracts/:id', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), validate({ params: schemas.contractParamsSchema }), controller.getContract);
  // CRM-13 — Statistik konversi CRM per sumber (laporan)
  r.get('/internal/stats/leads', authenticate(), requireService(SERVICE_SCOPES.REPORTS_READ), requireTenant(), validate({ query: schemas.leadStatsQuerySchema }), controller.leadStats);
  return r;
};
