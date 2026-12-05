'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, notImplemented } = require('@arkela/common');
// const controller = require('./contracts.controller');

/**
 * Rute modul "contracts" — CRM & Contract Service.
 * Spesifikasi tiap endpoint: task/05-contract-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./contracts.schemas.js. Jangan ubah path.
 */
module.exports = function contractsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // CRM-07 — Buat kontrak kelas
  r.post('/api/v1/contracts', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), idempotent(), notImplemented('CRM-07'));
  // CRM-08 — Daftar kontrak + filter status/cabang/tentor
  r.get('/api/v1/contracts', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('CRM-08'));
  // CRM-09 — Detail kontrak
  r.get('/api/v1/contracts/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.PARENT), requireTenant(), notImplemented('CRM-09'));
  // CRM-10 — Ubah tentor permanen / harga (wajib alasan)
  r.patch('/api/v1/contracts/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('CRM-10'));
  // CRM-11 — Batalkan kontrak dengan alasan
  r.post('/api/v1/contracts/:id/cancel', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('CRM-11'));
  return r;
};
