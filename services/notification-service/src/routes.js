'use strict';

const { Router } = require('express');

/**
 * Daftar semua modul rute Notification & Reporting Service.
 * Menambah modul baru = buat folder src/modules/<nama>/ dengan pola yang sama, lalu daftarkan di sini.
 */
const MODULES = [
  require('./modules/notifications/notifications.routes'),
  require('./modules/broadcasts/broadcasts.routes'),
  require('./modules/reports/reports.routes'),
  require('./modules/tickets/tickets.routes'),
  require('./modules/webhooks/webhooks.routes'),
];

function buildRouter(deps) {
  const router = Router();
  for (const mod of MODULES) router.use(mod(deps));
  return router;
}

module.exports = { buildRouter, MODULES };
