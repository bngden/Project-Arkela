'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, idempotent, notImplemented } = require('@arkela/common');
// const controller = require('./broadcasts.controller');

/**
 * Rute modul "broadcasts" — Notification & Reporting Service.
 * Spesifikasi tiap endpoint: task/10-notification-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./broadcasts.schemas.js. Jangan ubah path.
 */
module.exports = function broadcastsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // NTF-03 — Buat & jadwalkan broadcast template
  r.post('/api/v1/broadcasts', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), idempotent(), notImplemented('NTF-03'));
  // NTF-04 — Laporan terkirim/diterima/dibaca/gagal per penerima
  r.get('/api/v1/broadcasts/:id/report', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('NTF-04'));
  return r;
};
