'use strict';

const { Router } = require('express');
const { ROLES, PERMISSIONS } = require('@arkela/contracts');
const { authenticate, requireRoles, requirePermission, requireTenant, idempotent, validate } = require('@arkela/common');
const controller = require('./periods.controller');

/**
 * Rute modul "periods" — Payroll Service.
 * Spesifikasi tiap endpoint: task/09-payroll-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./periods.schemas.js. Jangan ubah path.
 */
module.exports = function periodsRoutes(deps) {
  const r = Router();
  const schema = require('./periods.schemas');
  // PAY-01 — Daftar periode & ringkasan
  r.get(
    '/api/v1/payroll-periods',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requirePermission(PERMISSIONS.FINANCE_MANAGE),
    requireTenant(),
    validate(schema.list),
    controller.list(deps),
  );
  // PAY-02 — Draf payroll per tentor
  r.get(
    '/api/v1/payroll-periods/:id',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requirePermission(PERMISSIONS.FINANCE_MANAGE),
    requireTenant(),
    validate(schema.detail),
    controller.detail(deps),
  );
  // PAY-03 — Tutup buku manual (selain job otomatis)
  r.post(
    '/api/v1/payroll-periods/:id/close',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requirePermission(PERMISSIONS.FINANCE_MANAGE),
    requireTenant(),
    validate(schema.close),
    controller.close(deps),
  );
  // PAY-04 — Setujui payroll & terbitkan slip
  r.post(
    '/api/v1/payroll-periods/:id/approve',
    authenticate(),
    requireRoles(ROLES.OWNER),
    requireTenant(),
    idempotent(),
    validate(schema.approve),
    controller.approve(deps),
  );
  // PAY-05 — Tandai sudah ditransfer
  r.post(
    '/api/v1/payroll-periods/:id/mark-transferred',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requirePermission(PERMISSIONS.FINANCE_MANAGE),
    requireTenant(),
    validate(schema.transfer),
    controller.transfer(deps),
  );
  // PAY-06 — Tambah bonus/potongan (wajib alasan)
  r.post(
    '/api/v1/payrolls/:id/adjustments',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requirePermission(PERMISSIONS.FINANCE_MANAGE),
    requireTenant(),
    validate(schema.adjust),
    controller.adjust(deps),
  );
  return r;
};
