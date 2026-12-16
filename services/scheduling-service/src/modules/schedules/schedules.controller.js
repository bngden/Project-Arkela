'use strict';

const { asyncHandler, branchScope } = require('@arkela/common');
const { ROLES } = require('@arkela/contracts');
const service = require('./schedules.service');

/**
 * Lapisan HTTP modul "schedules" — Scheduling Service.
 * Baca req.valid / req.params / req.auth, panggil service, kirim respons JSON.
 * Jangan menulis SQL atau logika bisnis di sini. Bungkus handler dengan asyncHandler().
 */
function buildController(deps) {
  return {
    confirm: asyncHandler(async (req, res) => {
      const result = await service.confirmSchedule(deps, {
        tenantId: req.tenantId, contractId: req.valid.params.id,
        input: req.valid.body, userId: req.auth.userId,
        isTutor: req.auth.roles.includes(ROLES.TUTOR),
        branchIds: req.auth.roles.includes(ROLES.TUTOR) ? null : branchScope(req), requestId: req.id,
      });
      res.json(result);
    }),
  };
}

module.exports = { buildController };
