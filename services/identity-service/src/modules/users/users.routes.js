'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const { createAuthService } = require('../auth/auth.service');
const { createAuthController } = require('../auth/auth.controller');
const { createUsersService } = require('./users.service');
const { createUsersController } = require('./users.controller');
const { createTokenIssuer } = require('../../tokens');
const { createRevoker } = require('../../revocation');
const schemas = require('./users.schemas');

/**
 * Rute modul "users" — Identity & Access Service.
 * Spesifikasi: task/02-identity-service/02-api.md
 */
module.exports = function usersRoutes(deps) {
  const r = Router();
  const authCtl = createAuthController(createAuthService({ db: deps.db, tokens: createTokenIssuer({ keys: deps.keys, config: deps.config }) }));
  const revoker = createRevoker({ config: deps.config, logger: deps.logger, redis: deps.redis });
  const ctl = createUsersController(createUsersService({ db: deps.db, internal: deps.internal, revoker }));
  const owner = [authenticate(), requireRoles(ROLES.OWNER), requireTenant()];

  // IDN-08 — Profil login, peran, izin, cabang (SELESAI)
  r.get('/api/v1/me', authenticate(), authCtl.me);
  // IDN-09 — Daftar staf tenant
  r.get('/api/v1/users', ...owner, validate({ query: schemas.listQuery }), ctl.list);
  // IDN-10 — Undang staf (Admin/Manajer)
  r.post('/api/v1/users', ...owner, validate({ body: schemas.inviteBody }), ctl.invite);
  // IDN-11 — Ubah peran & izin staf
  r.put('/api/v1/users/:id/roles', ...owner, validate({ params: schemas.idParams, body: schemas.rolesBody }), ctl.changeRoles);
  // IDN-12 — Atur penugasan cabang staf
  r.put('/api/v1/users/:id/branches', ...owner, validate({ params: schemas.idParams, body: schemas.branchesBody }), ctl.changeBranches);
  // IDN-13 — Nonaktifkan akun
  r.post('/api/v1/users/:id/deactivate', ...owner, validate({ params: schemas.idParams }), ctl.deactivate);
  return r;
};
