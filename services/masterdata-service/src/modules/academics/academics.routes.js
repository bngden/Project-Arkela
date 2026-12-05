'use strict';

const { Router } = require('express');
const { ROLES, TENANT_USERS } = require('@arkela/contracts');
const { tenantFromGateway, authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./academics.controller');

/**
 * Rute modul "academics" — User & Master Data Service.
 * Spesifikasi tiap endpoint: task/04-masterdata-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./academics.schemas.js. Jangan ubah path.
 */
module.exports = function academicsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // MDS-15 — Daftar jenjang
  r.get('/api/v1/levels', authenticate(), requireRoles(TENANT_USERS), requireTenant(), notImplemented('MDS-15'));
  // MDS-16 — Daftar mapel
  r.get('/api/v1/subjects', authenticate(), requireRoles(TENANT_USERS), requireTenant(), notImplemented('MDS-16'));
  // MDS-17 — Bank bab per mapel-jenjang (untuk evaluasi 45 detik)
  r.get('/api/v1/topics', authenticate(), requireRoles(TENANT_USERS), requireTenant(), notImplemented('MDS-17'));
  // MDS-18 — Daftar paket belajar
  r.get('/api/v1/packages', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-18'));
  // MDS-19 — Buat paket belajar & tarif
  r.post('/api/v1/packages', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-19'));
  // MDS-20 — Katalog program untuk Web Company Profile
  r.get('/public/v1/packages', tenantFromGateway(), notImplemented('MDS-20'));
  // MDS-21 — Tambah libur lembaga/cabang
  r.post('/api/v1/holidays', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-21'));
  return r;
};
