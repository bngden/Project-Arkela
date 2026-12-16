'use strict';

const { Router } = require('express');
const { validate } = require('@arkela/common');
const controller = require('./webhooks.controller');

/**
 * Rute modul "webhooks" — Notification & Reporting Service.
 * Spesifikasi tiap endpoint: task/10-notification-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./webhooks.schemas.js. Jangan ubah path.
 */
module.exports = function webhooksRoutes(deps) {
  const r = Router();
  const schema = require('./webhooks.schemas');
  // NTF-12 — Verifikasi langganan webhook (hub.mode, hub.verify_token, hub.challenge)
  r.get('/api/v1/webhooks/whatsapp', validate(schema.challenge), controller.challenge(deps));
  // NTF-13 — Status pesan & pesan masuk
  r.post('/api/v1/webhooks/whatsapp', validate(schema.receive), controller.receive(deps));
  return r;
};
