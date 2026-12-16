'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { tenantFromGateway, authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const { createSiteService } = require('./site.service');
const { createSiteController } = require('./site.controller');
const schemas = require('./site.schemas');

/**
 * Rute modul "site" — Tenant & Subscription Service.
 * Spesifikasi tiap endpoint: task/03-tenant-service/02-api.md
 */
module.exports = function siteRoutes(deps) {
  const r = Router();
  const ctl = createSiteController(createSiteService({ db: deps.db }));

  // TNT-13 — Konten Web Company Profile per host
  r.get('/public/v1/site', tenantFromGateway(), ctl.getPublic);
  // TNT-14 — Ubah konten situs
  r.put('/api/v1/site/settings', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), validate({ body: schemas.updateBody }), ctl.update);
  return r;
};
