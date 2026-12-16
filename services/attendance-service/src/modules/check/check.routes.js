'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, validate } = require('@arkela/common');
const schemas = require('./check.schemas');
const { buildController } = require('./check.controller');

/**
 * Rute modul "check" — Attendance & Session Service.
 * Spesifikasi tiap endpoint: task/07-attendance-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./check.schemas.js. Jangan ubah path.
 */
module.exports = function checkRoutes(deps) {
  const r = Router();
  const controller = buildController(deps);
  // ATT-01 — Check-in GPS + swafoto
  r.post('/api/v1/sessions/:id/check-in', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), idempotent(), validate({ params: schemas.sessionParamsSchema, body: schemas.checkInSchema }), controller.checkIn);
  // ATT-02 — Check-out
  r.post('/api/v1/sessions/:id/check-out', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), idempotent(), validate({ params: schemas.sessionParamsSchema, body: schemas.checkOutSchema }), controller.checkOut);
  // ATT-03 — Kirim evaluasi 45 detik (pemicu siklus tertutup)
  r.post('/api/v1/sessions/:id/report', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), idempotent(), validate({ params: schemas.sessionParamsSchema, body: schemas.reportSchema }), controller.submitReport);
  // ATT-04 — Ubah evaluasi (maks. 2 jam setelah kirim)
  r.patch('/api/v1/sessions/:id/report', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), validate({ params: schemas.sessionParamsSchema, body: schemas.reportSchema }), controller.updateReport);
  return r;
};
