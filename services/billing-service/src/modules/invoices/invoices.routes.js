'use strict';

const { Router } = require('express');
const { ROLES, PERMISSIONS } = require('@arkela/contracts');
const { authenticate, requireRoles, requirePermission, requireTenant, validate } = require('@arkela/common');
const controller = require('./invoices.controller');

/**
 * Rute modul "invoices" — Billing & Payment Service.
 * Spesifikasi tiap endpoint: task/08-billing-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./invoices.schemas.js. Jangan ubah path.
 */
module.exports = function invoicesRoutes(deps) {
  const r = Router();
  const schema = require('./invoices.schemas');
  // BIL-01 — Daftar invoice (orang tua: milik keluarganya)
  r.get(
    '/api/v1/invoices',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.PARENT),
    requireTenant(),
    validate(schema.list),
    controller.list(deps),
  );
  // BIL-02 — Detail invoice + item + pembayaran
  r.get(
    '/api/v1/invoices/:id',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.PARENT),
    requireTenant(),
    validate(schema.detail),
    controller.detail(deps),
  );
  // BIL-03 — Buat invoice draf manual
  r.post(
    '/api/v1/invoices',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requirePermission(PERMISSIONS.FINANCE_MANAGE),
    requireTenant(),
    validate(schema.create),
    controller.create(deps),
  );
  // BIL-04 — Tambah item/potongan pada draf
  r.post(
    '/api/v1/invoices/:id/items',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requirePermission(PERMISSIONS.FINANCE_MANAGE),
    requireTenant(),
    validate(schema.item),
    controller.item(deps),
  );
  // BIL-05 — Terbitkan invoice (nomor final, PDF, event invoice.issued)
  r.post(
    '/api/v1/invoices/:id/issue',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requirePermission(PERMISSIONS.FINANCE_MANAGE),
    requireTenant(),
    validate(schema.issue),
    controller.issue(deps),
  );
  // BIL-06 — Void invoice (koreksi = void + terbit ulang)
  r.post(
    '/api/v1/invoices/:id/void',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requirePermission(PERMISSIONS.FINANCE_MANAGE),
    requireTenant(),
    validate(schema.cancel),
    controller.cancel(deps),
  );
  return r;
};
