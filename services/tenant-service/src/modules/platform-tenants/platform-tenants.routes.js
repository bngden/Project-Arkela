'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, idempotent, validate } = require('@arkela/common');
const { createPlatformTenantsService } = require('./platform-tenants.service');
const { createPlatformTenantsController } = require('./platform-tenants.controller');
const schemas = require('./platform-tenants.schemas');

/**
 * Rute modul "platform-tenants" — Tenant & Subscription Service.
 * Spesifikasi tiap endpoint: task/03-tenant-service/02-api.md
 */
module.exports = function platformTenantsRoutes(deps) {
  const r = Router();
  const ctl = createPlatformTenantsController(createPlatformTenantsService({ db: deps.db, internal: deps.internal, logger: deps.logger }));
  const superAdmin = [authenticate(), requireRoles(ROLES.SUPER_ADMIN)];

  // TNT-01 — Registrasi tenant baru
  r.post('/platform/api/v1/tenants', ...superAdmin, idempotent(), validate({ body: schemas.createTenantBody }), ctl.create);
  // TNT-02 — Daftar tenant + filter status
  r.get('/platform/api/v1/tenants', ...superAdmin, validate({ query: schemas.listQuery }), ctl.list);
  // TNT-03 — Ubah status tenant
  r.patch('/platform/api/v1/tenants/:id/status', ...superAdmin, validate({ params: schemas.idParams, body: schemas.statusBody }), ctl.changeStatus);
  // TNT-04 — Buat/ubah paket langganan
  r.get('/platform/api/v1/subscription-invoices', ...superAdmin, ctl.listInvoices);
  r.post('/platform/api/v1/plans', ...superAdmin, validate({ body: schemas.planBody }), ctl.upsertPlan);
  // TNT-05 — Verifikasi pembayaran langganan
  r.post('/platform/api/v1/subscription-invoices/:id/mark-paid', ...superAdmin, validate({ params: schemas.idParams }), ctl.markInvoicePaid);
  return r;
};
