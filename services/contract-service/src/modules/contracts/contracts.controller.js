'use strict';


/**
 * Lapisan HTTP modul "contracts" — CRM & Contract Service.
 * Baca req.valid / req.params / req.auth, panggil service, kirim respons JSON.
 * Jangan menulis SQL atau logika bisnis di sini. Bungkus handler dengan asyncHandler().
 */
const { asyncHandler, branchScope } = require('@arkela/common');
const service = require('./contracts.service');

function buildController(deps) {
  return {
    create: asyncHandler(async (req, res) => {
      const result = await service.createContract(deps, {
        tenantId: req.tenantId, requestId: req.id, input: req.valid.body,
        createdBy: req.auth.userId, branchIds: branchScope(req),
      });
      res.status(201).json(result);
    }),
    list: asyncHandler(async (req, res) => {
      const result = await service.listContracts(deps, {
        tenantId: req.tenantId, filters: req.valid.query, branchIds: branchScope(req),
      });
      res.json(result);
    }),
    get: asyncHandler(async (req, res) => {
      const result = await service.getContractDetails(deps, {
        tenantId: req.tenantId, requestId: req.id, id: req.valid.params.id,
        actor: req.auth, branchIds: branchScope(req),
      });
      res.json(result);
    }),
    update: asyncHandler(async (req, res) => {
      const result = await service.updateContract(deps, {
        tenantId: req.tenantId, requestId: req.id, id: req.valid.params.id,
        input: req.valid.body, changedBy: req.auth.userId, branchIds: branchScope(req),
      });
      res.json(result);
    }),
    cancel: asyncHandler(async (req, res) => {
      const result = await service.cancelContract(deps, {
        tenantId: req.tenantId, requestId: req.id, id: req.valid.params.id,
        reason: req.valid.body.reason, changedBy: req.auth.userId, branchIds: branchScope(req),
      });
      res.json(result);
    }),
  };
}

module.exports = { buildController };
