'use strict';


/**
 * Lapisan HTTP modul "monitor" — Attendance & Session Service.
 * Baca req.valid / req.params / req.auth, panggil service, kirim respons JSON.
 * Jangan menulis SQL atau logika bisnis di sini. Bungkus handler dengan asyncHandler().
 */
const { asyncHandler, branchScope } = require('@arkela/common');
const service = require('./monitor.service');

function buildController(deps) {
  return {
    monitor: asyncHandler(async (req, res) => {
      const result = await service.listMonitor(deps, {
        tenantId: req.tenantId, filters: req.valid.query, branchIds: branchScope(req),
      });
      res.json(result);
    }),
    detail: asyncHandler(async (req, res) => {
      const result = await service.getDetail(deps, {
        tenantId: req.tenantId, sessionId: req.valid.params.sessionId, branchIds: branchScope(req),
      });
      res.json(result);
    }),
    review: asyncHandler(async (req, res) => {
      const result = await service.reviewAnomaly(deps, {
        tenantId: req.tenantId, sessionId: req.valid.params.sessionId,
        reviewerId: req.auth.userId, requestId: req.id || req.get('X-Request-Id'), body: req.valid.body,
        branchIds: branchScope(req),
      });
      res.json(result);
    }),
    reports: asyncHandler(async (req, res) => {
      const result = await service.listReports(deps, {
        tenantId: req.tenantId, filters: req.valid.query, branchIds: branchScope(req),
      });
      res.json(result);
    }),
  };
}

module.exports = { buildController };
