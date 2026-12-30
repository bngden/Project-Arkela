'use strict';

const { asyncHandler, branchScope, errors } = require('@arkela/common');

/** Lapisan HTTP modul "branches" — Tenant & Subscription Service. */
function createBranchesController(service) {
  return {
    list: asyncHandler(async (req, res) => {
      res.json(await service.list(req.tenantId, { ...req.valid.query, branchIds: branchScope(req) }));
    }),
    create: asyncHandler(async (req, res) => {
      res.status(201).json(await service.create({ tenantId: req.tenantId, body: req.valid.body }));
    }),
    update: asyncHandler(async (req, res) => {
      res.json(await service.update({ tenantId: req.tenantId, requestId: req.id, id: req.valid.params.id, patch: req.valid.body }));
    }),
    listRooms: asyncHandler(async (req, res) => {
      const { id } = req.valid.params;
      const scope = branchScope(req);
      if (scope && !scope.includes(id)) throw errors.forbidden('Cabang di luar cakupan Anda.');
      res.json({ data: await service.listRooms({ tenantId: req.tenantId, branchId: id }) });
    }),
    addRoom: asyncHandler(async (req, res) => {
      const { id } = req.valid.params;
      const scope = branchScope(req); // Admin hanya boleh mengelola ruangan di cabangnya
      if (scope && !scope.includes(id)) throw errors.forbidden('Cabang di luar cakupan Anda.');
      res.status(201).json(await service.addRoom({ tenantId: req.tenantId, branchId: id, body: req.valid.body }));
    }),
  };
}

module.exports = { createBranchesController };
