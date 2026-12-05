'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, notImplemented } = require('@arkela/common');
// const controller = require('./schedules.controller');

/**
 * Rute modul "schedules" — Scheduling Service.
 * Spesifikasi tiap endpoint: task/06-scheduling-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./schedules.schemas.js. Jangan ubah path.
 */
module.exports = function schedulesRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // SCH-10 — Kunci jadwal tentatif & bangkitkan sesi
  r.post('/api/v1/contracts/:id/schedule/confirm', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.TUTOR), requireTenant(), idempotent(), notImplemented('SCH-10'));
  return r;
};
