'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, notImplemented } = require('@arkela/common');
const { createAuthService } = require('../auth/auth.service');
const { createAuthController } = require('../auth/auth.controller');
const { createTokenIssuer } = require('../../tokens');

/**
 * Rute modul "users" — Identity & Access Service.
 * IDN-08 SUDAH DIIMPLEMENTASIKAN di fondasi. Spesifikasi: task/02-identity-service/02-api.md
 */
module.exports = function usersRoutes(deps) {
  const r = Router();
  const ctl = createAuthController(createAuthService({ db: deps.db, tokens: createTokenIssuer({ keys: deps.keys, config: deps.config }) }));

  // IDN-08 — Profil login, peran, izin, cabang (SELESAI)
  r.get('/api/v1/me', authenticate(), ctl.me);
  // IDN-09 — Daftar staf tenant
  r.get('/api/v1/users', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), notImplemented('IDN-09'));
  // IDN-10 — Undang staf (Admin/Manajer)
  r.post('/api/v1/users', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), notImplemented('IDN-10'));
  // IDN-11 — Ubah peran & izin staf
  r.put('/api/v1/users/:id/roles', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), notImplemented('IDN-11'));
  // IDN-12 — Atur penugasan cabang staf
  r.put('/api/v1/users/:id/branches', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), notImplemented('IDN-12'));
  // IDN-13 — Nonaktifkan akun
  r.post('/api/v1/users/:id/deactivate', authenticate(), requireRoles(ROLES.OWNER), requireTenant(), notImplemented('IDN-13'));
  return r;
};
