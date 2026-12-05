'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, notImplemented } = require('@arkela/common');
// const controller = require('./check.controller');

/**
 * Rute modul "check" — Attendance & Session Service.
 * Spesifikasi tiap endpoint: task/07-attendance-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./check.schemas.js. Jangan ubah path.
 */
module.exports = function checkRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // ATT-01 — Check-in GPS + swafoto
  r.post('/api/v1/sessions/:id/check-in', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), idempotent(), notImplemented('ATT-01'));
  // ATT-02 — Check-out
  r.post('/api/v1/sessions/:id/check-out', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), idempotent(), notImplemented('ATT-02'));
  // ATT-03 — Kirim evaluasi 45 detik (pemicu siklus tertutup)
  r.post('/api/v1/sessions/:id/report', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), idempotent(), notImplemented('ATT-03'));
  // ATT-04 — Ubah evaluasi (maks. 2 jam setelah kirim)
  r.patch('/api/v1/sessions/:id/report', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), notImplemented('ATT-04'));
  return r;
};
