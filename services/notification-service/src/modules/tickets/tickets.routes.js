'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./tickets.controller');

/**
 * Rute modul "tickets" — Notification & Reporting Service.
 * Spesifikasi tiap endpoint: task/10-notification-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./tickets.schemas.js. Jangan ubah path.
 */
module.exports = function ticketsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // NTF-08 — Buat tiket helpdesk
  r.post('/api/v1/tickets', authenticate(), requireRoles(ROLES.PARENT, ROLES.TUTOR, ROLES.ADMIN, ROLES.OWNER), requireTenant(), notImplemented('NTF-08'));
  // NTF-09 — Daftar tiket (pelapor: miliknya)
  r.get('/api/v1/tickets', authenticate(), requireRoles(ROLES.PARENT, ROLES.TUTOR, ROLES.ADMIN, ROLES.OWNER), requireTenant(), notImplemented('NTF-09'));
  // NTF-10 — Balas tiket
  r.post('/api/v1/tickets/:id/messages', authenticate(), requireRoles(ROLES.PARENT, ROLES.TUTOR, ROLES.ADMIN, ROLES.OWNER), requireTenant(), notImplemented('NTF-10'));
  // NTF-11 — Ubah status/penugasan tiket
  r.patch('/api/v1/tickets/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('NTF-11'));
  return r;
};
