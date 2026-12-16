'use strict';

const { asyncHandler, branchScope } = require('@arkela/common');
const service = require('./trials.service');

function buildTrialController(deps) {
  return {
    create: asyncHandler(async (req, res) => {
      const result = await service.createTrial(deps, {
        tenantId: req.tenantId,
        requestId: req.id,
        input: req.valid.body,
        createdBy: req.auth.userId,
        branchIds: branchScope(req),
      });
      res.status(201).json(result);
    }),
    evaluate: asyncHandler(async (req, res) => {
      const result = await service.evaluateTrial(deps, {
        tenantId: req.tenantId,
        requestId: req.id,
        trialId: req.valid.params.id,
        input: req.valid.body,
        actor: req.auth,
        branchIds: branchScope(req),
      });
      res.status(201).json(result);
    }),
  };
}

module.exports = { buildTrialController };
