'use strict';

const { Router } = require('express');
const { ROLES, PERMISSIONS } = require('@arkela/contracts');
const { authenticate, requireRoles, requirePermission, requireTenant, idempotent, notImplemented } = require('@arkela/common');
// const controller = require('./periods.controller');

/**
 * Rute modul "periods" — Payroll Service.
 * Spesifikasi tiap endpoint: task/09-payroll-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./periods.schemas.js. Jangan ubah path.
 */
module.exports = function periodsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // PAY-01 — Daftar periode & ringkasan
  r.get('/api/v1/payroll-periods', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.FINANCE_MANAGE), requireTenant(), notImplemented('PAY-01'));
  // PAY-02 — Draf payroll per tentor
  r.get('/api/v1/payroll-periods/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.FINANCE_MANAGE), requireTenant(), notImplemented('PAY-02'));
  // PAY-03 — Tutup buku manual (selain job otomatis)
  r.post('/api/v1/payroll-periods/:id/close', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.FINANCE_MANAGE), requireTenant(), notImplemented('PAY-03'));
  // PAY-04 — Setujui payroll & terbitkan slip
  r.post('/api/v1/payroll-periods/:id/approve', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), idempotent(), notImplemented('PAY-04'));
  // PAY-05 — Tandai sudah ditransfer
  r.post('/api/v1/payroll-periods/:id/mark-transferred', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.FINANCE_MANAGE), requireTenant(), notImplemented('PAY-05'));
  // PAY-06 — Tambah bonus/potongan (wajib alasan)
  r.post('/api/v1/payrolls/:id/adjustments', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.FINANCE_MANAGE), requireTenant(), notImplemented('PAY-06'));
  return r;
};
