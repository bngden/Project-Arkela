'use strict';

const { Router } = require('express');
const { ROLES, TENANT_USERS } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const { createSettingsService } = require('./settings.service');
const { createSettingsController } = require('./settings.controller');
const schemas = require('./settings.schemas');

/**
 * Rute modul "settings" — Tenant & Subscription Service.
 * Spesifikasi tiap endpoint: task/03-tenant-service/02-api.md
 */
module.exports = function settingsRoutes(deps) {
  const r = Router();
  const ctl = createSettingsController(createSettingsService({ db: deps.db }));

  // TNT-10 — Kebijakan operasional efektif
  r.get('/api/v1/settings', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ query: schemas.getQuery }), ctl.get);
  // TNT-11 — Ubah kebijakan operasional
  r.put('/api/v1/settings', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), validate({ body: schemas.updateBody }), ctl.update);
  // TNT-12 — Daftar fitur aktif tenant
  r.get('/api/v1/me/features', authenticate(), requireRoles(TENANT_USERS), requireTenant(), ctl.features);
  return r;
};
