'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, validate } = require('@arkela/common');
const schemas = require('./internal.schemas');
const { buildController } = require('./internal.controller');

/**
 * Rute modul "internal" — Attendance & Session Service.
 * Spesifikasi tiap endpoint: task/07-attendance-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./internal.schemas.js. Jangan ubah path.
 */
module.exports = function internalRoutes(deps) {
  const r = Router();
  const controller = buildController(deps);
  // ATT-10 — Statistik presensi per cabang/tentor (laporan)
  r.get('/internal/stats/attendance', authenticate(), requireService(SERVICE_SCOPES.REPORTS_READ), requireTenant(), validate({ query: schemas.statsQuerySchema }), controller.stats);
  return r;
};
