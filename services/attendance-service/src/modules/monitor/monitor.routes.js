'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const schemas = require('./monitor.schemas');
const { buildController } = require('./monitor.controller');

/**
 * Rute modul "monitor" — Attendance & Session Service.
 * Spesifikasi tiap endpoint: task/07-attendance-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./monitor.schemas.js. Jangan ubah path.
 */
module.exports = function monitorRoutes(deps) {
  const r = Router();
  const controller = buildController(deps);
  // ATT-05 — Monitor presensi hari ini (?date=&branch_id=)
  r.get('/api/v1/attendances/monitor', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ query: schemas.monitorQuerySchema }), controller.monitor);
  // ATT-08 — Review jurnal & evaluasi (filter skor < 3)
  r.get('/api/v1/attendances/reports', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ query: schemas.reportsQuerySchema }), controller.reports);
  // ATT-06 — Detail presensi: titik, jarak, foto (signed URL 15 menit)
  r.get('/api/v1/attendances/:sessionId', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.sessionParamsSchema }), controller.detail);
  // ATT-07 — Setujui/tolak presensi anomali
  r.post('/api/v1/attendances/:sessionId/review', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.sessionParamsSchema, body: schemas.reviewSchema }), controller.review);
  return r;
};
