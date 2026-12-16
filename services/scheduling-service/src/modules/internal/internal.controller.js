'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./internal.service');

function buildController(deps) {
  return {
    getSession: asyncHandler(async (req, res) => {
      const session = await service.getSessionForAttendance(deps, {
        tenantId: req.tenantId, id: req.valid.params.id,
      });
      res.json(session);
    }),
    conflictCheck: asyncHandler(async (req, res) => {
      const result = await service.checkConflicts(deps, {
        tenantId: req.tenantId, input: req.valid.body,
      });
      res.json(result);
    }),
    sessionStats: asyncHandler(async (req, res) => {
      const result = await service.getSessionStats(deps, {
        tenantId: req.tenantId, filters: req.valid.query,
      });
      res.json(result);
    }),
  };
}

module.exports = { buildController };
