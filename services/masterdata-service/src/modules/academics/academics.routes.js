'use strict';

const { Router } = require('express');
const { ROLES, TENANT_USERS } = require('@arkela/contracts');
const { tenantFromGateway, authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const { createAcademicsService } = require('./academics.service');
const { createAcademicsController } = require('./academics.controller');
const schemas = require('./academics.schemas');

/**
 * Rute modul "academics" — User & Master Data Service.
 * Spesifikasi tiap endpoint: task/04-masterdata-service/02-api.md
 */
module.exports = function academicsRoutes(deps) {
  const r = Router();
  const ctl = createAcademicsController(createAcademicsService({ db: deps.db, internal: deps.internal }));

  // MDS-15 — Daftar jenjang
  r.get('/api/v1/levels', authenticate(), requireRoles(TENANT_USERS), requireTenant(), ctl.levels);
  // MDS-16 — Daftar mapel
  r.get('/api/v1/subjects', authenticate(), requireRoles(TENANT_USERS), requireTenant(), ctl.subjects);
  // MDS-17 — Bank bab per mapel-jenjang (untuk evaluasi 45 detik)
  r.get('/api/v1/topics', authenticate(), requireRoles(TENANT_USERS), requireTenant(), validate({ query: schemas.topicsQuery }), ctl.topics);
  // MDS-18 — Daftar paket belajar
  r.get('/api/v1/packages', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ query: schemas.packagesQuery }), ctl.listPackages);
  // MDS-19 — Buat paket belajar & tarif
  r.post('/api/v1/packages', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ body: schemas.packageBody }), ctl.savePackage);
  // MDS-20 — Katalog program untuk Web Company Profile
  r.get('/public/v1/packages', tenantFromGateway(), ctl.publicPackages);
  r.get('/api/v1/holidays', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), ctl.listHolidays);
  // MDS-21 — Tambah libur lembaga/cabang
  r.post('/api/v1/holidays', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ body: schemas.holidayBody }), ctl.addHoliday);
  return r;
};
