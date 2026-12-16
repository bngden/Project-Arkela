'use strict';

const { asyncHandler } = require('@arkela/common');
const service = require('./internal.service');

function buildController(deps) {
  return {
    getContract: asyncHandler(async (req, res) => {
      const contract = await service.getContract(deps, {
        tenantId: req.tenantId, id: req.valid.params.id,
      });
      res.json(contract);
    }),
    leadStats: asyncHandler(async (req, res) => {
      const stats = await service.getLeadStats(deps, {
        tenantId: req.tenantId, filters: req.valid.query,
      });
      res.json(stats);
    }),
  };
}

module.exports = { buildController };
