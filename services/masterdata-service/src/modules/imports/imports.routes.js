'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./imports.controller');

/**
 * Rute modul "imports" — User & Master Data Service.
 * Spesifikasi tiap endpoint: task/04-masterdata-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./imports.schemas.js. Jangan ubah path.
 */
module.exports = function importsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // MDS-22 — Unggah XLSX untuk pratinjau
  r.post('/api/v1/imports', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-22'));
  // MDS-23 — Konfirmasi impor (berjalan di latar)
  r.post('/api/v1/imports/:id/confirm', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-23'));
  return r;
};
