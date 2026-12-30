'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, validate } = require('@arkela/common');
const { createInternalService } = require('./internal.service');
const { createInternalController } = require('./internal.controller');
const schemas = require('./internal.schemas');

/**
 * Rute modul "internal" — User & Master Data Service.
 * Spesifikasi tiap endpoint: task/04-masterdata-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./internal.schemas.js. Jangan ubah path.
 */
module.exports = function internalRoutes(deps) {
  const r = Router();
  const ctl = createInternalController(createInternalService({ db: deps.db, internal: deps.internal }));
  const svc = [authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant()];

  // MDS-24 — Tentor yang memenuhi syarat tiket Bursa
  r.get('/internal/tutors/eligible', ...svc, validate({ query: schemas.eligibleQuery }), ctl.eligibleTutors);
  // MDS-25 — Data tentor ringkas (nama, gender, kontak, status, tier)
  r.get('/internal/tutors/:id', ...svc, validate({ params: schemas.idParams }), ctl.tutorSummary);
  // MDS-26 — Detail paket untuk pembuatan kontrak
  r.get('/internal/packages/:id', ...svc, validate({ params: schemas.idParams }), ctl.packageDetail);
  // MDS-27 — Konversi prospek menjadi keluarga + siswa
  r.post('/internal/families-with-students', ...svc, validate({ body: schemas.familyWithStudentsBody }), ctl.familyWithStudents);
  // MDS-28 — Kontak orang tua (nomor WA, nama, opt-in) untuk notifikasi
  r.get('/internal/families/:id/contacts', ...svc, validate({ params: schemas.idParams }), ctl.familyContacts);
  // MDS-29 — Alamat + titik koordinat (titik acuan geofence Home Visit)
  r.get('/internal/family-addresses/:id', ...svc, validate({ params: schemas.idParams }), ctl.familyAddress);
  // Pemetaan akun login (user_id dari token) ke data master; dipakai Scheduling dan Attendance.
  r.get('/internal/tutors/by-user/:userId', ...svc, validate({ params: schemas.userParams }), ctl.tutorByUser);
  r.get('/internal/families/by-parent-user/:userId', ...svc, validate({ params: schemas.userParams }), ctl.familiesByParent);
  r.get('/internal/students/by-user/:userId', ...svc, validate({ params: schemas.userParams }), ctl.studentsByUser);
  return r;
};
