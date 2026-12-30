'use strict';

const { Router } = require('express');
const { ROLES, PERMISSIONS } = require('@arkela/contracts');
const { authenticate, requireRoles, requirePermission, requireTenant, validate } = require('@arkela/common');
const { createBranchesService } = require('./branches.service');
const { createBranchesController } = require('./branches.controller');
const schemas = require('./branches.schemas');

/**
 * Rute modul "branches" — Tenant & Subscription Service.
 * Spesifikasi tiap endpoint: task/03-tenant-service/02-api.md
 */
module.exports = function branchesRoutes(deps) {
  const r = Router();
  const ctl = createBranchesController(createBranchesService({ db: deps.db }));

  // TNT-06 — Daftar cabang sesuai cakupan
  r.get('/api/v1/branches', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ query: schemas.listQuery }), ctl.list);
  // TNT-07 — Tambah cabang
  r.post('/api/v1/branches', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), validate({ body: schemas.createBody }), ctl.create);
  // TNT-08 — Ubah cabang (alamat, koordinat, jam operasional)
  r.patch('/api/v1/branches/:id', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), validate({ params: schemas.idParams, body: schemas.updateBody }), ctl.update);
  // TNT-09 — Tambah ruangan
  r.get('/api/v1/branches/:id/rooms', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.idParams }), ctl.listRooms);
  r.post('/api/v1/branches/:id/rooms', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requirePermission(PERMISSIONS.ROOMS_MANAGE), requireTenant(), validate({ params: schemas.idParams, body: schemas.roomBody }), ctl.addRoom);
  return r;
};
