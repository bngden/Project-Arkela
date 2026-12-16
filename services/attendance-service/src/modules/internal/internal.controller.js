'use strict';


/**
 * Lapisan HTTP modul "internal" — Attendance & Session Service.
 * Baca req.valid / req.params / req.auth, panggil service, kirim respons JSON.
 * Jangan menulis SQL atau logika bisnis di sini. Bungkus handler dengan asyncHandler().
 */
const { asyncHandler } = require('@arkela/common');
const service = require('./internal.service');

function buildController(deps) {
  return {
    stats: asyncHandler(async (req, res) => {
      const result = await service.getAttendanceStats(deps, { tenantId: req.tenantId, filters: req.valid.query });
      res.json(result);
    }),
  };
}

module.exports = { buildController };
