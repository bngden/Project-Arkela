'use strict';

const { asyncHandler, errors } = require('@arkela/common');

/** Lapisan HTTP modul "site" — Tenant & Subscription Service. */
function createSiteController(service) {
  return {
    getPublic: asyncHandler(async (req, res) => {
      if (!req.tenantId) throw errors.badRequest('Konteks tenant tidak ditemukan (akses melalui domain lembaga).');
      res.set('Cache-Control', 'public, max-age=60');
      res.json(await service.getPublic(req.tenantId));
    }),
    update: asyncHandler(async (req, res) => {
      res.json(await service.update({ tenantId: req.tenantId, patch: req.valid.body }));
    }),
  };
}

module.exports = { createSiteController };
