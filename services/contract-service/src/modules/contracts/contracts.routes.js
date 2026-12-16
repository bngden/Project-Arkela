'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, validate } = require('@arkela/common');
const schemas = require('./contracts.schemas');
const { buildController } = require('./contracts.controller');

/**
 * Rute modul "contracts" — CRM & Contract Service.
 * Spesifikasi tiap endpoint: task/05-contract-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./contracts.schemas.js. Jangan ubah path.
 */
module.exports = function contractsRoutes(deps) {
  const r = Router();
  const controller = buildController(deps);
  // CRM-07 — Buat kontrak kelas
  r.post('/api/v1/contracts', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), idempotent(), validate({ body: schemas.createContractSchema }), controller.create);
  // CRM-08 — Daftar kontrak + filter status/cabang/tentor
  r.get('/api/v1/contracts', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ query: schemas.listContractsQuerySchema }), controller.list);
  // CRM-09 — Detail kontrak
  r.get('/api/v1/contracts/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.PARENT), requireTenant(), validate({ params: schemas.contractParamsSchema }), controller.get);
  // CRM-10 — Ubah tentor permanen / harga (wajib alasan)
  r.patch('/api/v1/contracts/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.contractParamsSchema, body: schemas.updateContractSchema }), controller.update);
  // CRM-11 — Batalkan kontrak dengan alasan
  r.post('/api/v1/contracts/:id/cancel', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.contractParamsSchema, body: schemas.cancelContractSchema }), controller.cancel);
  return r;
};
