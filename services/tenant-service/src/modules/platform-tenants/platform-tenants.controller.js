'use strict';

const { asyncHandler } = require('@arkela/common');

/** Lapisan HTTP modul "platform-tenants" — Tenant & Subscription Service. */
function createPlatformTenantsController(service) {
  return {
    create: asyncHandler(async (req, res) => {
      res.status(201).json(await service.createTenant({ actorUserId: req.auth.userId, requestId: req.id, body: req.valid.body }));
    }),
    list: asyncHandler(async (req, res) => {
      res.json(await service.listTenants(req.valid.query));
    }),
    changeStatus: asyncHandler(async (req, res) => {
      const { status, reason } = req.valid.body;
      res.json(await service.changeStatus({ actorUserId: req.auth.userId, requestId: req.id, id: req.valid.params.id, status, reason }));
    }),
    upsertPlan: asyncHandler(async (req, res) => {
      const { plan, created } = await service.upsertPlan({ actorUserId: req.auth.userId, body: req.valid.body });
      res.status(created ? 201 : 200).json(plan);
    }),
    listInvoices: asyncHandler(async (req, res) => {
      res.json({ data: await service.listInvoices() });
    }),
    markInvoicePaid: asyncHandler(async (req, res) => {
      res.json(await service.markInvoicePaid({ actorUserId: req.auth.userId, requestId: req.id, id: req.valid.params.id }));
    }),
  };
}

module.exports = { createPlatformTenantsController };
