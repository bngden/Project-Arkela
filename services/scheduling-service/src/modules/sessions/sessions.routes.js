'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, notImplemented } = require('@arkela/common');
// const controller = require('./sessions.controller');

/**
 * Rute modul "sessions" — Scheduling Service.
 * Spesifikasi tiap endpoint: task/06-scheduling-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./sessions.schemas.js. Jangan ubah path.
 */
module.exports = function sessionsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // SCH-11 — Kalender/monitor sesi (?date=&from=&to=&branch_id=&tutor_id=&status=)
  r.get('/api/v1/sessions', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('SCH-11'));
  // SCH-12 — Jadwal tentor (hari ini / rentang)
  r.get('/api/v1/tutor/sessions', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), notImplemented('SCH-12'));
  // SCH-13 — Detail sesi (dibatasi kepemilikan)
  r.get('/api/v1/sessions/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.TUTOR, ROLES.PARENT, ROLES.STUDENT), requireTenant(), notImplemented('SCH-13'));
  // SCH-14 — Pindah jadwal satu sesi
  r.post('/api/v1/sessions/:id/reschedule', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), idempotent(), notImplemented('SCH-14'));
  // SCH-15 — Ganti tentor untuk satu sesi (substitusi 1-klik)
  r.post('/api/v1/sessions/:id/substitute', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('SCH-15'));
  // SCH-16 — Batalkan sesi
  r.post('/api/v1/sessions/:id/cancel', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('SCH-16'));
  // SCH-17 — Pengajuan pindah jadwal/izin (FR-TTR-11, FR-ORT-08)
  r.post('/api/v1/reschedule-requests', authenticate(), requireRoles(ROLES.TUTOR, ROLES.PARENT), requireTenant(), notImplemented('SCH-17'));
  // SCH-18 — Setujui/tolak pengajuan
  r.post('/api/v1/reschedule-requests/:id/decide', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('SCH-18'));
  return r;
};
