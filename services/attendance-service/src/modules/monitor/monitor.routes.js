'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./monitor.controller');

/**
 * Rute modul "monitor" — Attendance & Session Service.
 * Spesifikasi tiap endpoint: task/07-attendance-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./monitor.schemas.js. Jangan ubah path.
 */
module.exports = function monitorRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // ATT-05 — Monitor presensi hari ini (?date=&branch_id=)
  r.get('/api/v1/attendances/monitor', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('ATT-05'));
  // ATT-06 — Detail presensi: titik, jarak, foto (signed URL 15 menit)
  r.get('/api/v1/attendances/:sessionId', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('ATT-06'));
  // ATT-07 — Setujui/tolak presensi anomali
  r.post('/api/v1/attendances/:sessionId/review', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('ATT-07'));
  // ATT-08 — Review jurnal & evaluasi (filter skor < 3)
  r.get('/api/v1/attendances/reports', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('ATT-08'));
  return r;
};
