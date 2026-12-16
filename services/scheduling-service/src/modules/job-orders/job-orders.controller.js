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
    tutorList: asyncHandler(async (req, res) => {
      const result = await service.listTutorJobOrders(deps, {
        tenantId: req.tenantId, userId: req.auth.userId, requestId: req.id,
      });
      res.json(result);
    }),
    apply: asyncHandler(async (req, res) => {
      const result = await service.applyToJobOrder(deps, {
        tenantId: req.tenantId, jobOrderId: req.valid.params.id,
        userId: req.auth.userId, input: req.valid.body, requestId: req.id,
      });
      res.status(201).json(result);
    }),
    withdraw: asyncHandler(async (req, res) => {
      const result = await service.withdrawApplication(deps, {
        tenantId: req.tenantId, jobOrderId: req.valid.params.id,
        applicationId: req.valid.params.applicationId, userId: req.auth.userId,
      });
      res.json(result);
    }),
    assign: asyncHandler(async (req, res) => {
      const result = await service.assignTutor(deps, {
        tenantId: req.tenantId, jobOrderId: req.valid.params.id,
        tutorId: req.valid.body.tutor_id, branchIds: branchScope(req), requestId: req.id,
      });
      res.json(result);
    }),
    magicLink: asyncHandler(async (req, res) => {
      const destination = await service.resolveApplyLink(deps, {
        tenantId: req.tenantId, code: req.valid.params.code,
      });
      res.redirect(302, destination);
    }),
  };
}

module.exports = { buildController };
