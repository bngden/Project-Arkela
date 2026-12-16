'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, validate } = require('@arkela/common');
const schemas = require('./schedules.schemas');
const { buildController } = require('./schedules.controller');

/**
 * Rute modul "schedules" — Scheduling Service.
 * Spesifikasi tiap endpoint: task/06-scheduling-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./schedules.schemas.js. Jangan ubah path.
 */
module.exports = function schedulesRoutes(deps) {
  const r = Router();
  const controller = buildController(deps);
  // SCH-10 — Kunci jadwal tentatif & bangkitkan sesi
  r.post('/api/v1/contracts/:id/schedule/confirm', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.TUTOR), requireTenant(), idempotent(), validate({ params: schemas.contractParamsSchema, body: schemas.confirmScheduleBodySchema }), controller.confirm);
  return r;
};
