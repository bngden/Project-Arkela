'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, validate } = require('@arkela/common');
const { createInternalController } = require('./internal.controller');
const { createInternalService } = require('./internal.service');
const { createBranchesService } = require('../branches/branches.service');
const { createSettingsService } = require('../settings/settings.service');
const { resolveQuery } = require('./internal.schemas');
const branchSchemas = require('../branches/branches.schemas');
const settingsSchemas = require('../settings/settings.schemas');

/**
 * Rute modul "internal" — Tenant & Subscription Service.
 * Spesifikasi: task/03-tenant-service/02-api.md
 */
module.exports = function internalRoutes(deps) {
  const r = Router();
  const ctl = createInternalController({
    db: deps.db,
    branches: createBranchesService({ db: deps.db }),
    settings: createSettingsService({ db: deps.db }),
    internalService: createInternalService({ db: deps.db }),
  });
  const internalAuth = [authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant()];

  // TNT-16 — Resolusi host/slug -> tenant (SELESAI)
  r.get('/internal/tenants/resolve', authenticate(), requireService(SERVICE_SCOPES.TENANT_RESOLVE), validate({ query: resolveQuery }), ctl.resolveTenant);
  // TNT-17 — Daftar cabang tenant (laporan, Scheduling)
  r.get('/internal/branches', ...internalAuth, validate({ query: branchSchemas.listQuery }), ctl.listBranches);
  // TNT-18 — Detail cabang: kode, koordinat, jam operasional
  r.get('/internal/branches/:id', ...internalAuth, validate({ params: branchSchemas.idParams }), ctl.getBranch);
  // TNT-19 — Kebijakan operasional efektif untuk service lain
  r.get('/internal/settings', ...internalAuth, validate({ query: settingsSchemas.getQuery }), ctl.getSettings);
  // TNT-20 — Batas paket & pemakaian (dipakai Master Data saat menambah tentor/siswa aktif)
  r.get('/internal/plan-limits', ...internalAuth, ctl.planLimits);
  return r;
};
