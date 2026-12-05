'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./tutors.controller');

/**
 * Rute modul "tutors" — User & Master Data Service.
 * Spesifikasi tiap endpoint: task/04-masterdata-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./tutors.schemas.js. Jangan ubah path.
 */
module.exports = function tutorsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // MDS-01 — Daftar & filter tentor (status, mapel, jenjang, kecamatan)
  r.get('/api/v1/tutors', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-01'));
  // MDS-02 — Tambah tentor (status pending)
  r.post('/api/v1/tutors', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-02'));
  // MDS-03 — Detail tentor
  r.get('/api/v1/tutors/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-03'));
  // MDS-04 — Ubah profil, tingkatan, area layanan
  r.patch('/api/v1/tutors/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-04'));
  // MDS-05 — Approve/suspend/block/archive
  r.patch('/api/v1/tutors/:id/status', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-05'));
  // MDS-06 — Atur kompetensi mapel-jenjang
  r.put('/api/v1/tutors/:id/competencies', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('MDS-06'));
  // MDS-07 — Profil diri tentor (PWA)
  r.get('/api/v1/tutor/profile', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), notImplemented('MDS-07'));
  // MDS-08 — Atur ketersediaan mingguan (FR-TTR-04)
  r.put('/api/v1/tutors/:id/availabilities', authenticate(), requireRoles(ROLES.TUTOR, ROLES.ADMIN), requireTenant(), notImplemented('MDS-08'));
  return r;
};
