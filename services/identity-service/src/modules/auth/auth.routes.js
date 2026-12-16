'use strict';

const { Router } = require('express');
const { ROLES } = require('@arkela/contracts');
const { tenantFromGateway, authenticate, requireRoles, requireTenant, validate } = require('@arkela/common');
const { createAuthService } = require('./auth.service');
const { createAuthController } = require('./auth.controller');
const { createTokenIssuer } = require('../../tokens');
const schemas = require('./auth.schemas');

/**
 * Rute modul "auth" — Identity & Access Service.
 * Spesifikasi: task/02-identity-service/02-api.md
 */
module.exports = function authRoutes(deps) {
  const r = Router();
  const service = createAuthService({ db: deps.db, tokens: createTokenIssuer({ keys: deps.keys, config: deps.config }) });
  const ctl = createAuthController(service);

  // IDN-01 — Login email + kata sandi (SELESAI)
  r.post('/api/v1/auth/login', tenantFromGateway(), validate({ body: schemas.loginBody }), ctl.login);
  // IDN-02 — Minta OTP WhatsApp (Tentor)
  r.post('/api/v1/auth/otp/request', tenantFromGateway({ required: true }), validate({ body: schemas.otpRequestBody }), ctl.requestOtp);
  // IDN-03 — Tukar OTP dengan token
  r.post('/api/v1/auth/otp/verify', tenantFromGateway({ required: true }), validate({ body: schemas.otpVerifyBody }), ctl.verifyOtp);
  // IDN-04 — Tukar magic link dengan token
  r.post('/api/v1/auth/magic-link/consume', tenantFromGateway(), validate({ body: schemas.magicLinkConsumeBody }), ctl.consumeMagicLink);
  // IDN-05 — Rotasi refresh token (SELESAI)
  r.post('/api/v1/auth/refresh', tenantFromGateway(), validate({ body: schemas.refreshBody }), ctl.refresh);
  // IDN-06 — Cabut refresh token perangkat (SELESAI)
  r.post('/api/v1/auth/logout', authenticate(), validate({ body: schemas.logoutBody }), ctl.logout);
  // IDN-07 — Terbitkan magic link untuk Orang Tua/Siswa
  r.post('/api/v1/users/:id/magic-link', authenticate(), requireRoles(ROLES.OWNER, ROLES.ADMIN), requireTenant(), validate({ params: schemas.userIdParams }), ctl.issueFamilyMagicLink);
  return r;
};
