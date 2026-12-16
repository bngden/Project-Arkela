'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, validate } = require('@arkela/common');
const schemas = require('./internal.schemas');
const { buildController } = require('./internal.controller');

/**
 * Rute modul "internal" — Scheduling Service.
 * Spesifikasi tiap endpoint: task/06-scheduling-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./internal.schemas.js. Jangan ubah path.
 */
module.exports = function internalRoutes(deps) {
  const r = Router();
  const controller = buildController(deps);
  // SCH-19 — Data sesi untuk presensi (status, tutor, waktu, mode, titik acuan, siswa)
  r.get('/internal/sessions/:id', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), validate({ params: schemas.sessionParamsSchema }), controller.getSession);
  // SCH-20 — Cek bentrok pola jadwal sebelum kontrak disimpan
  r.post('/internal/conflict-check', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), validate({ body: schemas.conflictCheckSchema }), controller.conflictCheck);
  // SCH-21 — Statistik sesi per cabang & mode (laporan)
  r.get('/internal/stats/sessions', authenticate(), requireService(SERVICE_SCOPES.REPORTS_READ), requireTenant(), validate({ query: schemas.sessionStatsQuerySchema }), controller.sessionStats);
  return r;
};
