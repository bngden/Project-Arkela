'use strict';

const { Router } = require('express');
const { z } = require('zod');
const { SERVICE_SCOPES } = require('@arkela/contracts');
const { authenticate, requireService, requireTenant, validate, asyncHandler, AppError, safeEqual, env } = require('@arkela/common');
const { createTokenIssuer } = require('../../tokens');
const { createInternalService } = require('./internal.service');
const { createInternalController } = require('./internal.controller');
const schemas = require('./internal.schemas');

const tokenBody = z.object({
  grant_type: z.literal('client_credentials'),
  client_id: z.string().min(1).max(40),
  client_secret: z.string().min(1).max(200),
});

/**
 * Rute internal Identity. IDN-14 dan IDN-16 SUDAH DIIMPLEMENTASIKAN di fondasi.
 * Spesifikasi: task/02-identity-service/02-api.md
 */
module.exports = function internalRoutes(deps) {
  const r = Router();
  const tokens = createTokenIssuer({ keys: deps.keys, config: deps.config });
  const ctl = createInternalController(createInternalService({ db: deps.db }));

  // IDN-14 — Token layanan (client credentials) (SELESAI)
  r.post('/internal/oauth/token', validate({ body: tokenBody }), asyncHandler(async (req, res) => {
    const { client_id: clientId, client_secret: secret } = req.valid.body;
    const expected = tokens.KNOWN_CLIENTS.includes(clientId) ? env(`${clientId.toUpperCase()}_CLIENT_SECRET`, `${clientId}_dev_secret`) : null;
    if (!expected || !safeEqual(secret, expected)) throw new AppError('UNAUTHENTICATED', 'Kredensial layanan tidak valid.');
    res.json(tokens.serviceToken(clientId));
  }));
  // IDN-15 — Buat akun Owner/Tentor/Orang Tua dari service lain
  r.post('/internal/users', authenticate(), requireService(SERVICE_SCOPES.INTERNAL), requireTenant(), validate({ body: schemas.createUserBody }), ctl.createUser);
  // IDN-16 — Kunci publik JWT (JWKS) (SELESAI)
  r.get('/.well-known/jwks.json', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=600');
    res.json(deps.keys.jwks);
  });
  return r;
};
