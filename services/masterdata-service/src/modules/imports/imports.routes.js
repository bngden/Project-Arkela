'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const { createImportsService } = require('./imports.service');
const { createImportsController } = require('./imports.controller');
const { createObjectStorage } = require('../../integrations/object-storage');
const schemas = require('./imports.schemas');

/**
 * Rute modul "imports" — User & Master Data Service.
 * Spesifikasi tiap endpoint: task/04-masterdata-service/02-api.md
 */
module.exports = function importsRoutes(deps) {
  const r = Router();
  const storage = deps.storage || createObjectStorage((deps.config && deps.config.storage) || {});
  const ctl = createImportsController(createImportsService({ db: deps.db, internal: deps.internal, storage, logger: deps.logger }));
  const staff = [authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant()];

  // MDS-22 — Unggah XLSX untuk pratinjau (multipart; body dibaca controller, bukan express.json)
  r.post('/api/v1/imports', ...staff, ctl.upload);
  // MDS-23 — Konfirmasi impor (berjalan di latar)
  r.post('/api/v1/imports/:id/confirm', ...staff, validate({ params: schemas.idParams }), ctl.confirm);
  return r;
};
