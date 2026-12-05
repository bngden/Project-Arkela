'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./internal.controller');

/**
 * Rute modul "internal" — CRM & Contract Service.
 * Spesifikasi tiap endpoint: task/05-contract-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./internal.schemas.js. Jangan ubah path.
 */
module.exports = function internalRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // CRM-12 — Data kontrak lengkap untuk service lain
  r.get('/internal/contracts/:id', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('CRM-12'));
  // CRM-13 — Statistik konversi CRM per sumber (laporan)
  r.get('/internal/stats/leads', authenticate(), requireService(SERVICE_SCOPES.REPORTS_READ), requireTenant(), notImplemented('CRM-13'));
  return r;
};
