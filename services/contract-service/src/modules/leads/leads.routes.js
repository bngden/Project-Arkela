'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { tenantFromGateway, authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const schemas = require('./leads.schemas');
const { buildController } = require('./leads.controller');
const trialSchemas = require('../trials/trials.schemas');
const { buildTrialController } = require('../trials/trials.controller');

/**
 * Rute modul "leads" — CRM & Contract Service.
 * Spesifikasi tiap endpoint: task/05-contract-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./leads.schemas.js. Jangan ubah path.
 */
module.exports = function leadsRoutes(deps) {
  const r = Router();
  const controller = buildController(deps);
  const trialController = buildTrialController(deps);
  // CRM-01 — Formulir pendaftaran/booking trial dari situs publik
  r.post('/public/v1/leads', tenantFromGateway(), validate({ body: schemas.createPublicLeadSchema }), controller.createPublic);
  // CRM-02 — Papan kanban prospek + filter cabang/sumber/status
  r.get('/api/v1/leads', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ query: schemas.listLeadsQuerySchema }), controller.list);
  // CRM-03 — Input prospek manual (Instagram, rujukan, walk-in, dll.)
  r.post('/api/v1/leads', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ body: schemas.createManualLeadSchema }), controller.createManual);
  // CRM-04 — Ubah status/catatan prospek
  r.patch('/api/v1/leads/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.updateLeadParamsSchema, body: schemas.updateLeadSchema }), controller.update);
  // CRM-05 — Jadwalkan trial class (kontrak is_trial, kuota 1)
  r.get('/api/v1/trials', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), trialController.list);
  r.post('/api/v1/trials', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ body: trialSchemas.createTrialSchema }), trialController.create);
  // CRM-06 — Isi evaluasi trial (FR-ADM-08)
  r.post('/api/v1/trials/:id/evaluation', authenticate(), requireRoles(ROLES.TUTOR, ROLES.ADMIN), requireTenant(), validate({ params: trialSchemas.evaluationParamsSchema, body: trialSchemas.evaluationSchema }), trialController.evaluate);
  return r;
};
