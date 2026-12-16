'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { tenantFromGateway, authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const schemas = require('./job-orders.schemas');
const { buildController } = require('./job-orders.controller');

/**
 * Rute modul "job-orders" — Scheduling Service.
 * Spesifikasi tiap endpoint: task/06-scheduling-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./job-orders.schemas.js. Jangan ubah path.
 */
module.exports = function jobOrdersRoutes(deps) {
  const r = Router();
  const controller = buildController(deps);
  // SCH-01 — Publikasikan kontrak (status open) ke Bursa
  r.post('/api/v1/contracts/:id/job-order', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.jobOrderParamsSchema }), controller.publish);
  // SCH-02 — Daftar tiket + jumlah pelamar
  r.get('/api/v1/job-orders', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ query: schemas.listQuerySchema }), controller.list);
  // SCH-03 — Pelamar tersaring & terurut (jarak, rating, beban)
  r.get('/api/v1/job-orders/:id/applications', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.jobOrderParamsSchema }), controller.applications);
  // SCH-04 — Teks 'Salin Format Siaran WA' (SRS Tabel 5.5)
  r.get('/api/v1/job-orders/:id/broadcast-text', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.jobOrderParamsSchema }), controller.broadcastText);
  // SCH-05 — Lowongan yang memenuhi syarat untuk tentor login
  r.get('/api/v1/tutor/job-orders', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), controller.tutorList);
  // SCH-06 — Tentor melamar
  r.post('/api/v1/job-orders/:id/applications', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), validate({ params: schemas.jobOrderParamsSchema, body: schemas.applyBodySchema }), controller.apply);
  // SCH-07 — Tarik lamaran (selama tiket open)
  r.post('/api/v1/job-orders/:id/applications/:applicationId/withdraw', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), validate({ params: schemas.withdrawParamsSchema }), controller.withdraw);
  // SCH-08 — Tetapkan tentor
  r.post('/api/v1/job-orders/:id/assign', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.jobOrderParamsSchema, body: schemas.assignBodySchema }), controller.assign);
  // SCH-09 — Tautan lamaran dari siaran WhatsApp (magic apply link)
  r.get('/j/:code', tenantFromGateway(), validate({ params: schemas.codeParamsSchema }), controller.magicLink);
  return r;
};
