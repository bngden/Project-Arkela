'use strict';

const { Router } = require('express');

/**
 * Daftar semua modul rute Tenant & Subscription Service.
 * Menambah modul baru = buat folder src/modules/<nama>/ dengan pola yang sama, lalu daftarkan di sini.
 */
const MODULES = [
  require('./modules/platform-tenants/platform-tenants.routes'),
  require('./modules/branches/branches.routes'),
  require('./modules/settings/settings.routes'),
  require('./modules/site/site.routes'),
  require('./modules/internal/internal.routes'),
];

function buildRouter(deps) {
  const router = Router();
  for (const mod of MODULES) router.use(mod(deps));
  return router;
}

module.exports = { buildRouter, MODULES };
