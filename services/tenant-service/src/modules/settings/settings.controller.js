'use strict';

const { asyncHandler, errors } = require('@arkela/common');
const { branchScope } = require('@arkela/common');

/** Lapisan HTTP modul "settings" — Tenant & Subscription Service. */
function createSettingsController(service) {
  /** Admin hanya boleh melihat/mengubah cabang dalam cakupannya (bids). */
  function assertBranchAllowed(req, branchId) {
    const scope = branchScope(req);
    if (branchId && scope && !scope.includes(branchId)) throw errors.forbidden('Cabang di luar cakupan Anda.');
  }

  return {
    get: asyncHandler(async (req, res) => {
      const { branch_id: branchId } = req.valid.query;
      assertBranchAllowed(req, branchId);
      res.json(await service.getEffective(req.tenantId, branchId || null));
    }),
    update: asyncHandler(async (req, res) => {
      const { branch_id: branchId, settings } = req.valid.body;
      res.json(await service.update({
        tenantId: req.tenantId,
        userId: req.auth.userId,
        requestId: req.id,
        branchId: branchId || null,
        settings,
      }));
    }),
    features: asyncHandler(async (req, res) => {
      res.json(await service.features(req.tenantId));
    }),
  };
}

module.exports = { createSettingsController };
