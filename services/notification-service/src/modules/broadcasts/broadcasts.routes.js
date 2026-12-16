'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, validate } = require('@arkela/common');
const controller = require('./broadcasts.controller');

/**
 * Rute modul "broadcasts" — Notification & Reporting Service.
 * Spesifikasi tiap endpoint: task/10-notification-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./broadcasts.schemas.js. Jangan ubah path.
 */
module.exports = function broadcastsRoutes(deps) {
  const r = Router();
  const schema = require('./broadcasts.schemas');
  // NTF-03 — Buat & jadwalkan broadcast template
  r.post('/api/v1/broadcasts', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), idempotent(), validate(schema.create), controller.create(deps));
  // NTF-04 — Laporan terkirim/diterima/dibaca/gagal per penerima
  r.get('/api/v1/broadcasts/:id/report', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate(schema.report), controller.report(deps));
  return r;
};
