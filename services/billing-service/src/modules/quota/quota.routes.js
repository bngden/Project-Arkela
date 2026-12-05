'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, notImplemented } = require('@arkela/common');
// const controller = require('./quota.controller');

/**
 * Rute modul "quota" — Billing & Payment Service.
 * Spesifikasi tiap endpoint: task/08-billing-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./quota.schemas.js. Jangan ubah path.
 */
module.exports = function quotaRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // BIL-11 — Saldo & mutasi kuota (?contract_id=&student_id=)
  r.get('/api/v1/quota', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.PARENT), requireTenant(), notImplemented('BIL-11'));
  // BIL-12 — Penyesuaian kuota manual (wajib alasan)
  r.post('/api/v1/quota/adjustments', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), idempotent(), notImplemented('BIL-12'));
  return r;
};
