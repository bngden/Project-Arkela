'use strict';

const { Router } = require('express');

/**
 * Daftar semua modul rute Attendance & Session Service.
 * Menambah modul baru = buat folder src/modules/<nama>/ dengan pola yang sama, lalu daftarkan di sini.
 */
const MODULES = [
  require('./modules/check/check.routes'),
  require('./modules/monitor/monitor.routes'),
  require('./modules/family/family.routes'),
  require('./modules/internal/internal.routes'),
];

function buildRouter(deps) {
  const router = Router();
  for (const mod of MODULES) router.use(mod(deps));
  return router;
}

module.exports = { buildRouter, MODULES };
