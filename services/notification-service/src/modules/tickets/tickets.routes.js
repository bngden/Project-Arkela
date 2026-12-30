'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const controller = require('./tickets.controller');

/**
 * Rute modul "tickets" — Notification & Reporting Service.
 * Spesifikasi tiap endpoint: task/10-notification-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./tickets.schemas.js. Jangan ubah path.
 */
module.exports = function ticketsRoutes(deps) {
  const r = Router();
  const schema = require('./tickets.schemas');
  // NTF-08 — Buat tiket helpdesk
  r.post('/api/v1/tickets', authenticate(), requireRoles(ROLES.PARENT, ROLES.TUTOR, ROLES.ADMIN, ROLES.OWNER), requireTenant(), validate(schema.create), controller.create(deps));
  // NTF-09 — Daftar tiket (pelapor: miliknya)
  r.get('/api/v1/tickets', authenticate(), requireRoles(ROLES.PARENT, ROLES.TUTOR, ROLES.ADMIN, ROLES.OWNER), requireTenant(), validate(schema.list), controller.list(deps));
  // Riwayat pesan tiket (pelapor: miliknya)
  r.get('/api/v1/tickets/:id/messages', authenticate(), requireRoles(ROLES.PARENT, ROLES.TUTOR, ROLES.ADMIN, ROLES.OWNER), requireTenant(), validate(schema.messages), controller.messages(deps));
  // NTF-10 — Balas tiket
  r.post('/api/v1/tickets/:id/messages', authenticate(), requireRoles(ROLES.PARENT, ROLES.TUTOR, ROLES.ADMIN, ROLES.OWNER), requireTenant(), validate(schema.message), controller.message(deps));
  // NTF-11 — Ubah status/penugasan tiket
  r.patch('/api/v1/tickets/:id', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate(schema.update), controller.update(deps));
  return r;
};
