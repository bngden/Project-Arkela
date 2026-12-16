'use strict';

const { Router } = require('express');
const { authenticate, validate } = require('@arkela/common');
const controller = require('./notifications.controller');

/**
 * Rute modul "notifications" — Notification & Reporting Service.
 * Spesifikasi tiap endpoint: task/10-notification-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./notifications.schemas.js. Jangan ubah path.
 */
module.exports = function notificationsRoutes(deps) {
  const r = Router();
  const schema = require('./notifications.schemas');
  // NTF-01 — Kotak notifikasi pengguna
  r.get('/api/v1/notifications', authenticate(), validate(schema.list), controller.list(deps));
  // NTF-02 — Tandai dibaca
  r.post('/api/v1/notifications/:id/read', authenticate(), validate(schema.read), controller.read(deps));
  return r;
};
