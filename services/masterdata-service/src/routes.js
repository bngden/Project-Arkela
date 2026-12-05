'use strict';

const { Router } = require('express');

/**
 * Daftar semua modul rute User & Master Data Service.
 * Menambah modul baru = buat folder src/modules/<nama>/ dengan pola yang sama, lalu daftarkan di sini.
 */
const MODULES = [
  require('./modules/tutors/tutors.routes'),
  require('./modules/families/families.routes'),
  require('./modules/academics/academics.routes'),
  require('./modules/imports/imports.routes'),
  require('./modules/internal/internal.routes'),
];

function buildRouter(deps) {
  const router = Router();
  for (const mod of MODULES) router.use(mod(deps));
  return router;
}

module.exports = { buildRouter, MODULES };
