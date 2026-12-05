'use strict';

const { Router } = require('express');
const { ROLES, PERMISSIONS } = require('@arkela/contracts');
const { authenticate, requireRoles, requirePermission, requireTenant, notImplemented } = require('@arkela/common');
// const controller = require('./branches.controller');

/**
 * Rute modul "branches" — Tenant & Subscription Service.
 * Spesifikasi tiap endpoint: task/03-tenant-service/02-api.md
 * Cara mengerjakan: ganti notImplemented('<ID>') dengan handler controller,
 * tambahkan validate({ body: schema }) dari ./branches.schemas.js. Jangan ubah path.
 */
module.exports = function branchesRoutes(deps) { // eslint-disable-line no-unused-vars
  const r = Router();
  // TNT-06 — Daftar cabang sesuai cakupan
  r.get('/api/v1/branches', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), notImplemented('TNT-06'));
  // TNT-07 — Tambah cabang
  r.post('/api/v1/branches', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), notImplemented('TNT-07'));
  // TNT-08 — Ubah cabang (alamat, koordinat, jam operasional)
  r.patch('/api/v1/branches/:id', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), notImplemented('TNT-08'));
  // TNT-09 — Tambah ruangan
  r.post('/api/v1/branches/:id/rooms', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.ROOMS_MANAGE), requireTenant(), notImplemented('TNT-09'));
  return r;
};
