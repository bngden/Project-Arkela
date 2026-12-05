'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./tutor.controller');

/**
 * Rute modul "tutor" — Payroll Service.
 * Spesifikasi tiap endpoint: task/09-payroll-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./tutor.schemas.js. Jangan ubah path.
 */
module.exports = function tutorRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // PAY-07 — Estimasi honor berjalan periode ini
  r.get('/api/v1/tutor/earnings', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), notImplemented('PAY-07'));
  // PAY-08 — Daftar slip gaji
  r.get('/api/v1/tutor/payslips', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), notImplemented('PAY-08'));
  // PAY-09 — Unduh slip (signed URL 15 menit)
  r.get('/api/v1/tutor/payslips/:id', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), notImplemented('PAY-09'));
  return r;
};
