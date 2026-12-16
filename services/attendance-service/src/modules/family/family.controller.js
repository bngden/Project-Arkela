'use strict';


/**
 * Lapisan HTTP modul "family" — Attendance & Session Service.
 * Baca req.valid / req.params / req.auth, panggil service, kirim respons JSON.
 * Jangan menulis SQL atau logika bisnis di sini. Bungkus handler dengan asyncHandler().
 */
const { asyncHandler } = require('@arkela/common');
const service = require('./family.service');

function buildController(deps) {
  return {
    reports: asyncHandler(async (req, res) => {
      const result = await service.listReports(deps, {
        tenantId: req.tenantId, userId: req.auth.userId, roles: req.auth.roles,
        requestId: req.id || req.get('X-Request-Id'), filters: req.valid.query,
      });
      res.json(result);
    }),
  };
}

module.exports = { buildController };
