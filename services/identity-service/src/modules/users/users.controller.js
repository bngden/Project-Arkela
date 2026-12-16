'use strict';

const { asyncHandler } = require('@arkela/common');

/** Lapisan HTTP modul "users" — Identity & Access Service. */
function createUsersController(service) {
  const ctx = (req) => ({ tenantId: req.tenantId, actorUserId: req.auth.userId, requestId: req.id });
  return {
    list: asyncHandler(async (req, res) => {
      res.json(await service.list(req.tenantId, req.valid.query));
    }),
    invite: asyncHandler(async (req, res) => {
      res.status(201).json(await service.invite({ tenantId: req.tenantId, requestId: req.id, body: req.valid.body }));
    }),
    changeRoles: asyncHandler(async (req, res) => {
      res.json(await service.changeRoles({ ...ctx(req), userId: req.valid.params.id, body: req.valid.body }));
    }),
    changeBranches: asyncHandler(async (req, res) => {
      res.json(await service.changeBranches({ ...ctx(req), userId: req.valid.params.id, branchIds: req.valid.body.branch_ids }));
    }),
    deactivate: asyncHandler(async (req, res) => {
      res.json(await service.deactivate({ ...ctx(req), userId: req.valid.params.id }));
    }),
  };
}

module.exports = { createUsersController };
