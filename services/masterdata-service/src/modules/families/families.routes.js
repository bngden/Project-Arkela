'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./families.controller');

/**
 * Rute modul "families" — User & Master Data Service.
 * Spesifikasi tiap endpoint: task/04-masterdata-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./families.schemas.js. Jangan ubah path.
 */
module.exports = function familiesRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // MDS-09 — Daftar keluarga
  r.get('/api/v1/families', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-09'));
  // MDS-10 — Buat keluarga + alamat
  r.post('/api/v1/families', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-10'));
  // MDS-11 — Detail keluarga + anak
  r.get('/api/v1/families/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.PARENT), requireTenant(), notImplemented('MDS-11'));
  // MDS-12 — Tambah alamat keluarga
  r.post('/api/v1/families/:id/addresses', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-12'));
  // MDS-13 — Tambah siswa
  r.post('/api/v1/students', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-13'));
  // MDS-14 — Ubah siswa & profil pedagogis
  r.patch('/api/v1/students/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-14'));
  return r;
};
