'use strict';

const { Router } = require('express');
const { ROLES, PERMISSIONS } = require('@arkela/contracts');
const { authenticate, requireRoles, requirePermission, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./invoices.controller');

/**
 * Rute modul "invoices" — Billing & Payment Service.
 * Spesifikasi tiap endpoint: task/08-billing-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./invoices.schemas.js. Jangan ubah path.
 */
module.exports = function invoicesRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // BIL-01 — Daftar invoice (orang tua: milik keluarganya)
  r.get('/api/v1/invoices', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.PARENT), requireTenant(), notImplemented('BIL-01'));
  // BIL-02 — Detail invoice + item + pembayaran
  r.get('/api/v1/invoices/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.PARENT), requireTenant(), notImplemented('BIL-02'));
  // BIL-03 — Buat invoice draf manual
  r.post('/api/v1/invoices', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.FINANCE_MANAGE), requireTenant(), notImplemented('BIL-03'));
  // BIL-04 — Tambah item/potongan pada draf
  r.post('/api/v1/invoices/:id/items', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.FINANCE_MANAGE), requireTenant(), notImplemented('BIL-04'));
  // BIL-05 — Terbitkan invoice (nomor final, PDF, event invoice.issued)
  r.post('/api/v1/invoices/:id/issue', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.FINANCE_MANAGE), requireTenant(), notImplemented('BIL-05'));
  // BIL-06 — Void invoice (koreksi = void + terbit ulang)
  r.post('/api/v1/invoices/:id/void', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.FINANCE_MANAGE), requireTenant(), notImplemented('BIL-06'));
  return r;
};
