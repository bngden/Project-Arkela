'use strict';


/**
 * Lapisan HTTP modul "leads" — CRM & Contract Service.
 * Baca req.valid / req.params / req.auth, panggil service, kirim respons JSON.
 * Jangan menulis SQL atau logika bisnis di sini. Bungkus handler dengan asyncHandler().
 */
const { asyncHandler, branchScope, errors } = require('@arkela/common');
const service = require('./leads.service');

function buildController(deps) {
  return {
    createPublic: asyncHandler(async (req, res) => {
      const lead = await service.createLead(deps, {
        tenantId: req.tenantId, requestId: req.id, input: req.valid.body, source: 'website',
        captchaToken: req.valid.body.captcha_token,
      });
      res.status(201).json(lead);
    }),
    list: asyncHandler(async (req, res) => {
      const result = await service.listLeads(deps, {
        tenantId: req.tenantId, filters: req.valid.query, branchIds: branchScope(req),
      });
      res.json(result);
    }),
    createManual: asyncHandler(async (req, res) => {
      const branchIds = branchScope(req);
      if (branchIds && (!req.valid.body.branch_id || !branchIds.includes(req.valid.body.branch_id))) {
        throw errors.forbidden('Prospek harus berada di cabang yang menjadi cakupan Anda.');
      }
      const lead = await service.createLead(deps, {
        tenantId: req.tenantId, requestId: req.id, input: req.valid.body,
        source: req.valid.body.source, createdBy: req.auth.userId,
      });
      res.status(201).json(lead);
    }),
    update: asyncHandler(async (req, res) => {
      const lead = await service.updateLead(deps, {
        tenantId: req.tenantId, requestId: req.id, id: req.valid.params.id,
        input: req.valid.body, changedBy: req.auth.userId, branchIds: branchScope(req),
      });
      res.json(lead);
    }),
  };
}

module.exports = { buildController };
