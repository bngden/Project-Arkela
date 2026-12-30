'use strict';

const { asyncHandler } = require('@arkela/common');

/** Lapisan HTTP modul "families" — User & Master Data Service. */
function createFamiliesController(service) {
  const ctx = (req) => ({ tenantId: req.tenantId, requestId: req.id });
  return {
    list: asyncHandler(async (req, res) => res.json(await service.list(req.tenantId, req.valid.query))),
    create: asyncHandler(async (req, res) => res.status(201).json(await service.create({ tenantId: req.tenantId, body: req.valid.body }))),
    get: asyncHandler(async (req, res) => {
      res.json(await service.get({ tenantId: req.tenantId, id: req.valid.params.id, actor: { userId: req.auth.userId, roles: req.auth.roles } }));
    }),
    mine: asyncHandler(async (req, res) => {
      res.json(await service.mine({ tenantId: req.tenantId, actor: { userId: req.auth.userId, roles: req.auth.roles } }));
    }),
    addAddress: asyncHandler(async (req, res) => {
      res.status(201).json(await service.addAddress({ tenantId: req.tenantId, familyId: req.valid.params.id, body: req.valid.body }));
    }),
    createStudent: asyncHandler(async (req, res) => res.status(201).json(await service.createStudent({ ...ctx(req), body: req.valid.body }))),
    updateStudent: asyncHandler(async (req, res) => {
      res.json(await service.updateStudent({ ...ctx(req), id: req.valid.params.id, body: req.valid.body }));
    }),
  };
}

module.exports = { createFamiliesController };
