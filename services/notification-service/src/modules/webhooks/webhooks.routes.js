'use strict';

const { Router } = require('express');
const { notImplemented } = require('@arkela/common');
// const controller = require('./webhooks.controller');

/**
 * Rute modul "webhooks" — Notification & Reporting Service.
 * Spesifikasi tiap endpoint: task/10-notification-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./webhooks.schemas.js. Jangan ubah path.
 */
module.exports = function webhooksRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // NTF-12 — Verifikasi langganan webhook (hub.mode, hub.verify_token, hub.challenge)
  r.get('/api/v1/webhooks/whatsapp', notImplemented('NTF-12'));
  // NTF-13 — Status pesan & pesan masuk
  r.post('/api/v1/webhooks/whatsapp', notImplemented('NTF-13'));
  return r;
};
