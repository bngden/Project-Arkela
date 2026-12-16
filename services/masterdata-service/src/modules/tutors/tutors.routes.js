'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const { createTutorsService } = require('./tutors.service');
const { createTutorsController } = require('./tutors.controller');
const schemas = require('./tutors.schemas');

/**
 * Rute modul "tutors" — User & Master Data Service.
 * Spesifikasi tiap endpoint: task/04-masterdata-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./tutors.schemas.js. Jangan ubah path.
 */
module.exports = function tutorsRoutes(deps) {
  const r = Router();
  const ctl = createTutorsController(createTutorsService({ db: deps.db, internal: deps.internal }));
  const staff = [authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant()];

  // MDS-01 — Daftar & filter tentor (status, mapel, jenjang, kecamatan)
  r.get('/api/v1/tutors', ...staff, validate({ query: schemas.listQuery }), ctl.list);
  // MDS-02 — Tambah tentor (status pending)
  r.post('/api/v1/tutors', ...staff, validate({ body: schemas.createBody }), ctl.create);
  // MDS-03 — Detail tentor
  r.get('/api/v1/tutors/:id', ...staff, validate({ params: schemas.idParams }), ctl.get);
  // MDS-04 — Ubah profil, tingkatan, area layanan
  r.patch('/api/v1/tutors/:id', ...staff, validate({ params: schemas.idParams, body: schemas.updateBody }), ctl.update);
  // MDS-05 — Approve/suspend/block/archive
  r.patch('/api/v1/tutors/:id/status', ...staff, validate({ params: schemas.idParams, body: schemas.statusBody }), ctl.changeStatus);
  // MDS-06 — Atur kompetensi mapel-jenjang
  r.put('/api/v1/tutors/:id/competencies', ...staff, validate({ params: schemas.idParams, body: schemas.competenciesBody }), ctl.setCompetencies);
  // MDS-07 — Profil diri tentor (PWA)
  r.get('/api/v1/tutor/profile', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), ctl.myProfile);
  // MDS-08 — Atur ketersediaan mingguan (FR-TTR-04)
  r.put('/api/v1/tutors/:id/availabilities', authenticate(), requireRoles(ROLES.TUTOR, ROLES.ADMIN), requireTenant(), validate({ params: schemas.idParams, body: schemas.availabilitiesBody }), ctl.setAvailabilities);
  return r;
};
