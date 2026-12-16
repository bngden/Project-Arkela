'use strict';

const { asyncHandler, branchScope } = require('@arkela/common');
const service = require('./job-orders.service');

function buildController(deps) {
  return {
    publish: asyncHandler(async (req, res) => {
      const result = await service.publishJobOrder(deps, {
        tenantId: req.tenantId, contractId: req.valid.params.id,
        createdBy: req.auth && (req.auth.sub || req.auth.userId), requestId: req.id,
        branchIds: branchScope(req),
      });
      res.status(201).json(result);
    }),
    list: asyncHandler(async (req, res) => {
      const result = await service.listJobOrders(deps, {
        tenantId: req.tenantId, filters: req.valid.query, branchIds: branchScope(req),
      });
      res.json(result);
    }),
    applications: asyncHandler(async (req, res) => {
      const result = await service.listApplications(deps, {
        tenantId: req.tenantId, jobOrderId: req.valid.params.id, requestId: req.id, branchIds: branchScope(req),
      });
      res.json(result);
    }),
    broadcastText: asyncHandler(async (req, res) => {
      const result = await service.getBroadcastText(deps, {
        tenantId: req.tenantId, jobOrderId: req.valid.params.id, branchIds: branchScope(req),
      });
      res.json(result);
    }),
  };
}

module.exports = { buildController };
