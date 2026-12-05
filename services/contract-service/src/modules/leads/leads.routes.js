'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { tenantFromGateway, authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./leads.controller');

/**
 * Rute modul "leads" — CRM & Contract Service.
 * Spesifikasi tiap endpoint: task/05-contract-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./leads.schemas.js. Jangan ubah path.
 */
module.exports = function leadsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // CRM-01 — Formulir pendaftaran/booking trial dari situs publik
  r.post('/public/v1/leads', tenantFromGateway(), notImplemented('CRM-01'));
  // CRM-02 — Papan kanban prospek + filter cabang/sumber/status
  r.get('/api/v1/leads', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('CRM-02'));
  // CRM-03 — Input prospek manual (Instagram, rujukan, walk-in, dll.)
  r.post('/api/v1/leads', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('CRM-03'));
  // CRM-04 — Ubah status/catatan prospek
  r.patch('/api/v1/leads/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('CRM-04'));
  // CRM-05 — Jadwalkan trial class (kontrak is_trial, kuota 1)
  r.post('/api/v1/trials', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('CRM-05'));
  // CRM-06 — Isi evaluasi trial (FR-ADM-08)
  r.post('/api/v1/trials/:id/evaluation', authenticate(), requireRoles(ROLES.TUTOR, ROLES.ADMIN), requireTenant(), notImplemented('CRM-06'));
  return r;
};
