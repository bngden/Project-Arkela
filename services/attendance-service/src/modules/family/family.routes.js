'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./family.controller');

/**
 * Rute modul "family" — Attendance & Session Service.
 * Spesifikasi tiap endpoint: task/07-attendance-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./family.schemas.js. Jangan ubah path.
 */
module.exports = function familyRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // ATT-09 — Riwayat laporan belajar anak (Portal Keluarga)
  r.get('/api/v1/families/me/reports', authenticate(), requireRoles(ROLES.PARENT, ROLES.STUDENT), requireTenant(), notImplemented('ATT-09'));
  return r;
};
