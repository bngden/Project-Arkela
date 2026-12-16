'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const schemas = require('./family.schemas');
const { buildController } = require('./family.controller');

/**
 * Rute modul "family" — Attendance & Session Service.
 * Spesifikasi tiap endpoint: task/07-attendance-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./family.schemas.js. Jangan ubah path.
 */
module.exports = function familyRoutes(deps) {
  const r = Router();
  const controller = buildController(deps);
  // ATT-09 — Riwayat laporan belajar anak (Portal Keluarga)
  r.get('/api/v1/families/me/reports', authenticate(), requireRoles(ROLES.PARENT, ROLES.STUDENT), requireTenant(), validate({ query: schemas.reportsQuerySchema }), controller.reports);
  return r;
};
