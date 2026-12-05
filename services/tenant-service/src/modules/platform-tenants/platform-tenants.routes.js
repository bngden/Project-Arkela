'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, idempotent, notImplemented } = require('@arkela/common');
// const controller = require('./platform-tenants.controller');

/**
 * Rute modul "platform-tenants" — Tenant & Subscription Service.
 * Spesifikasi tiap endpoint: task/03-tenant-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./platform-tenants.schemas.js. Jangan ubah path.
 */
module.exports = function platformTenantsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // TNT-01 — Registrasi tenant baru
  r.post('/platform/api/v1/tenants', authenticate(), requireRoles(ROLES.SUPER_ADMIN), idempotent(), notImplemented('TNT-01'));
  // TNT-02 — Daftar tenant + filter status
  r.get('/platform/api/v1/tenants', authenticate(), requireRoles(ROLES.SUPER_ADMIN), notImplemented('TNT-02'));
  // TNT-03 — Ubah status tenant
  r.patch('/platform/api/v1/tenants/:id/status', authenticate(), requireRoles(ROLES.SUPER_ADMIN), notImplemented('TNT-03'));
  // TNT-04 — Buat/ubah paket langganan
  r.post('/platform/api/v1/plans', authenticate(), requireRoles(ROLES.SUPER_ADMIN), notImplemented('TNT-04'));
  // TNT-05 — Verifikasi pembayaran langganan
  r.post('/platform/api/v1/subscription-invoices/:id/mark-paid', authenticate(), requireRoles(ROLES.SUPER_ADMIN), notImplemented('TNT-05'));
  return r;
};
