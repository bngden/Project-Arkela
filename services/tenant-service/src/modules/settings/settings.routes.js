'use strict';

const { Router } = require('express');
const { ROLES, TENANT_USERS } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./settings.controller');

/**
 * Rute modul "settings" — Tenant & Subscription Service.
 * Spesifikasi tiap endpoint: task/03-tenant-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./settings.schemas.js. Jangan ubah path.
 */
module.exports = function settingsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // TNT-10 — Kebijakan operasional efektif
  r.get('/api/v1/settings', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('TNT-10'));
  // TNT-11 — Ubah kebijakan operasional
  r.put('/api/v1/settings', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), notImplemented('TNT-11'));
  // TNT-12 — Daftar fitur aktif tenant
  r.get('/api/v1/me/features', authenticate(), requireRoles(TENANT_USERS), requireTenant(), notImplemented('TNT-12'));
  return r;
};
