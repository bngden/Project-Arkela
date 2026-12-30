'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, validate } = require('@arkela/common');
const schemas = require('./sessions.schemas');
const { buildController } = require('./sessions.controller');

/**
 * Rute modul "sessions" — Scheduling Service.
 * Spesifikasi tiap endpoint: task/06-scheduling-service/02-api.md
 * Validasi dan otorisasi berada sebelum handler; jangan ubah path atau middleware.
 */
module.exports = function sessionsRoutes(deps) {
  const r = Router();
  const controller = buildController(deps);
  // SCH-11 — Kalender/monitor sesi (?date=&from=&to=&branch_id=&tutor_id=&status=)
  r.get('/api/v1/sessions', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.PARENT, ROLES.STUDENT), requireTenant(), validate({ query: schemas.sessionsQuerySchema }), controller.calendar);
  // SCH-12 — Jadwal tentor (hari ini / rentang)
  r.get('/api/v1/tutor/sessions', authenticate(), requireRoles(ROLES.TUTOR), requireTenant(), validate({ query: schemas.sessionsQuerySchema }), controller.tutorCalendar);
  // SCH-13 — Detail sesi (dibatasi kepemilikan)
  r.get('/api/v1/sessions/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.TUTOR, ROLES.PARENT, ROLES.STUDENT), requireTenant(), validate({ params: schemas.sessionParamsSchema }), controller.detail);
  // SCH-14 — Pindah jadwal satu sesi
  r.post('/api/v1/sessions/:id/reschedule', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), idempotent(), validate({ params: schemas.sessionParamsSchema, body: schemas.rescheduleBodySchema }), controller.reschedule);
  // SCH-15 — Ganti tentor untuk satu sesi (substitusi 1-klik)
  r.post('/api/v1/sessions/:id/substitute', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.sessionParamsSchema, body: schemas.substituteBodySchema }), controller.substitute);
  // SCH-16 — Batalkan sesi
  r.post('/api/v1/sessions/:id/cancel', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.sessionParamsSchema, body: schemas.cancelBodySchema }), controller.cancel);
  // SCH-17 — Pengajuan pindah jadwal/izin (FR-TTR-11, FR-ORT-08)
  r.post('/api/v1/reschedule-requests', authenticate(), requireRoles(ROLES.TUTOR, ROLES.PARENT), requireTenant(), validate({ body: schemas.createRequestBodySchema }), controller.createRequest);
  // Daftar pengajuan: Owner/Admin untuk ditinjau, tentor dan orang tua melihat miliknya
  r.get('/api/v1/reschedule-requests', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.TUTOR, ROLES.PARENT), requireTenant(), validate({ query: schemas.requestsQuerySchema }), controller.listRequests);
  // SCH-18 — Setujui/tolak pengajuan
  r.post('/api/v1/reschedule-requests/:id/decide', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.requestParamsSchema, body: schemas.decideRequestBodySchema }), controller.decideRequest);
  return r;
};
