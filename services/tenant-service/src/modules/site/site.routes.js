'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { tenantFromGateway, authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./site.controller');

/**
 * Rute modul "site" — Tenant & Subscription Service.
 * Spesifikasi tiap endpoint: task/03-tenant-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./site.schemas.js. Jangan ubah path.
 */
module.exports = function siteRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // TNT-13 — Konten Web Company Profile per host
  r.get('/public/v1/site', tenantFromGateway(), notImplemented('TNT-13'));
  // TNT-14 — Ubah konten situs
  r.put('/api/v1/site/settings', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), notImplemented('TNT-14'));
  return r;
};
