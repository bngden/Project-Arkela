'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./internal.controller');

/**
 * Rute modul "internal" — Scheduling Service.
 * Spesifikasi tiap endpoint: task/06-scheduling-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./internal.schemas.js. Jangan ubah path.
 */
module.exports = function internalRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // SCH-19 — Data sesi untuk presensi (status, tutor, waktu, mode, titik acuan, siswa)
  r.get('/internal/sessions/:id', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('SCH-19'));
  // SCH-20 — Cek bentrok pola jadwal sebelum kontrak disimpan
  r.post('/internal/conflict-check', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('SCH-20'));
  // SCH-21 — Statistik sesi per cabang & mode (laporan)
  r.get('/internal/stats/sessions', authenticate(), requireService(SERVICE_SCOPES.REPORTS_READ), requireTenant(), notImplemented('SCH-21'));
  return r;
};
