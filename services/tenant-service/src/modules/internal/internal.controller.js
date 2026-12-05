'use strict';

const { asyncHandler, AppError } = require('@arkela/common');
const repo = require('./internal.repository');

/** TNT-16 — resolusi host/slug ke tenant (dipakai API Gateway). */
function createInternalController({ db }) {
  return {
    resolveTenant: asyncHandler(async (req, res) => {
      const { slug, host } = req.valid.query;
      const tenant = slug ? await repo.findTenantBySlug(db, slug) : await repo.findTenantByDomain(db, host);
      if (!tenant) throw new AppError('TENANT_NOT_FOUND');
      res.json({ tenant_id: tenant.id, slug: tenant.slug, name: tenant.name, status: tenant.status, timezone: tenant.timezone });
    }),
  };
}

module.exports = { createInternalController };
