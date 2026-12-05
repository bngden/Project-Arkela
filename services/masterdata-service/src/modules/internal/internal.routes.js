'use strict';

const { Router } = require('express');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./internal.controller');

/**
 * Rute modul "internal" — User & Master Data Service.
 * Spesifikasi tiap endpoint: task/04-masterdata-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./internal.schemas.js. Jangan ubah path.
 */
module.exports = function internalRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // MDS-24 — Tentor yang memenuhi syarat tiket Bursa
  r.get('/internal/tutors/eligible', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('MDS-24'));
  // MDS-25 — Data tentor ringkas (nama, gender, kontak, status, tier)
  r.get('/internal/tutors/:id', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('MDS-25'));
  // MDS-26 — Detail paket untuk pembuatan kontrak
  r.get('/internal/packages/:id', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('MDS-26'));
  // MDS-27 — Konversi prospek menjadi keluarga + siswa
  r.post('/internal/families-with-students', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('MDS-27'));
  // MDS-28 — Kontak orang tua (nomor WA, nama, opt-in) untuk notifikasi
  r.get('/internal/families/:id/contacts', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('MDS-28'));
  // MDS-29 — Alamat + titik koordinat (titik acuan geofence Home Visit)
  r.get('/internal/family-addresses/:id', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), notImplemented('MDS-29'));
  return r;
};
