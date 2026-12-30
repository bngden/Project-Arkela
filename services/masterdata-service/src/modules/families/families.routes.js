'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const { createFamiliesService } = require('./families.service');
const { createFamiliesController } = require('./families.controller');
const schemas = require('./families.schemas');

/**
 * Rute modul "families" — User & Master Data Service.
 * Spesifikasi tiap endpoint: task/04-masterdata-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./families.schemas.js. Jangan ubah path.
 */
module.exports = function familiesRoutes(deps) {
  const r = Router();
  const ctl = createFamiliesController(createFamiliesService({ db: deps.db, internal: deps.internal }));
  const staff = [authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant()];

  // MDS-09 — Daftar keluarga
  r.get('/api/v1/families', ...staff, validate({ query: schemas.listQuery }), ctl.list);
  // MDS-10 — Buat keluarga + alamat
  r.post('/api/v1/families', ...staff, validate({ body: schemas.createFamilyBody }), ctl.create);
  // Keluarga akun orang tua yang login (tanpa ID tugas); harus sebelum /:id.
  r.get('/api/v1/families/me', authenticate(), requireRoles(ROLES.PARENT), requireTenant(), ctl.mine);
  // MDS-11 — Detail keluarga + anak
  r.get('/api/v1/families/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.PARENT), requireTenant(), validate({ params: schemas.idParams }), ctl.get);
  // MDS-12 — Tambah alamat keluarga
  r.post('/api/v1/families/:id/addresses', ...staff, validate({ params: schemas.idParams, body: schemas.address }), ctl.addAddress);
  // MDS-13 — Tambah siswa
  r.post('/api/v1/students', ...staff, validate({ body: schemas.createStudentBody }), ctl.createStudent);
  // MDS-14 — Ubah siswa & profil pedagogis
  r.patch('/api/v1/students/:id', ...staff, validate({ params: schemas.idParams, body: schemas.updateStudentBody }), ctl.updateStudent);
  return r;
};
