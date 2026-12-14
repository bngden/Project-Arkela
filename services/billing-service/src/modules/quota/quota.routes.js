'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, validate } = require('@arkela/common');
const controller = require('./quota.controller');

/**
 * Rute modul "quota" — Billing & Payment Service.
 * Spesifikasi tiap endpoint: task/08-billing-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./quota.schemas.js. Jangan ubah path.
 */
module.exports = function quotaRoutes(deps) {
  const r = Router();
  const schema = require('./quota.schemas');
  // BIL-11 — Saldo & mutasi kuota (?contract_id=&student_id=)
  r.get(
    '/api/v1/quota',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.PARENT),
    requireTenant(),
    validate(schema.balance),
    controller.balance(deps),
  );
  // BIL-12 — Penyesuaian kuota manual (wajib alasan)
  r.post(
    '/api/v1/quota/adjustments',
    authenticate(),
    requireRoles(ROLES.OWNER, ROLES.ADMIN),
    requireTenant(),
    idempotent(),
    validate(schema.adjust),
    controller.adjust(deps),
  );
  return r;
};
