'use strict';

const { asyncHandler, AppError } = require('@arkela/common');
const repo = require('./internal.repository');

/** Lapisan HTTP modul internal: TNT-16 (resolusi tenant) dan TNT-17..20 (delegasi ke service modul lain). */
function createInternalController({ db, branches, settings, internalService }) {
  return {
    resolveTenant: asyncHandler(async (req, res) => {
      const { slug, host } = req.valid.query;
      const tenant = slug ? await repo.findTenantBySlug(db, slug) : await repo.findTenantByDomain(db, host);
      if (!tenant) throw new AppError('TENANT_NOT_FOUND');
      res.json({ tenant_id: tenant.id, slug: tenant.slug, name: tenant.name, status: tenant.status, timezone: tenant.timezone });
    }),
    // TNT-17 — token layanan melihat semua cabang tenant (tanpa pembatasan cakupan Admin)
    listBranches: asyncHandler(async (req, res) => {
      res.json(await branches.list(req.tenantId, { ...req.valid.query, branchIds: null }));
    }),
    // TNT-18
    getBranch: asyncHandler(async (req, res) => {
      res.json(await branches.get(req.tenantId, req.valid.params.id));
    }),
    // TNT-19
    getSettings: asyncHandler(async (req, res) => {
      res.json(await settings.getEffective(req.tenantId, req.valid.query.branch_id || null));
    }),
    // TNT-20
    planLimits: asyncHandler(async (req, res) => {
      res.json(await internalService.planLimits(req.tenantId));
    }),
  };
}

module.exports = { createInternalController };
