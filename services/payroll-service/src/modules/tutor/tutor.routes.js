'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const controller = require('./tutor.controller');

/**
 * Rute modul "tutor" — Payroll Service.
 * Spesifikasi tiap endpoint: task/09-payroll-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./tutor.schemas.js. Jangan ubah path.
 */
module.exports = function tutorRoutes(deps) {
  const r = Router();
  const schema = require('./tutor.schemas');
  // PAY-07 — Estimasi honor berjalan periode ini
  r.get(
    '/api/v1/tutor/earnings',
    authenticate(),
    requireRoles(ROLES.TUTOR),
    requireTenant(),
    validate(schema.earnings),
    controller.earnings(deps),
  );
  // PAY-08 — Daftar slip gaji
  r.get(
    '/api/v1/tutor/payslips',
    authenticate(),
    requireRoles(ROLES.TUTOR),
    requireTenant(),
    validate(schema.payslips),
    controller.payslips(deps),
  );
  // PAY-09 — Unduh slip (signed URL 15 menit)
  r.get(
    '/api/v1/tutor/payslips/:id',
    authenticate(),
    requireRoles(ROLES.TUTOR),
    requireTenant(),
    validate(schema.download),
    controller.download(deps),
  );
  return r;
};
