'use strict';

const { Router } = require('express');
const { authenticate, notImplemented } = require('@arkela/common');
// const controller = require('./notifications.controller');

/**
 * Rute modul "notifications" — Notification & Reporting Service.
 * Spesifikasi tiap endpoint: task/10-notification-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./notifications.schemas.js. Jangan ubah path.
 */
module.exports = function notificationsRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // NTF-01 — Kotak notifikasi pengguna
  r.get('/api/v1/notifications', authenticate(), notImplemented('NTF-01'));
  // NTF-02 — Tandai dibaca
  r.post('/api/v1/notifications/:id/read', authenticate(), notImplemented('NTF-02'));
  return r;
};
