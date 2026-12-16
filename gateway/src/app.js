'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { createProxyMiddleware } = require('http-proxy-middleware');
const pinoHttp = require('pino-http');
const { matchGatewayRoute, TOKEN_TYPES } = require('@arkela/contracts');
const { requestId, verifyJwt, AppError, errorHandler, notFound, asyncHandler, REDIS_KEYS } = require('@arkela/common');
const { authorizeRequest } = require('./policy');
const { mountDocs } = require('./docs');

/**
 * API Gateway Arkela (infrastruktur, bukan service inti).
 * Alur: request-id -> keamanan header -> rate limit -> cocokkan rute -> resolusi tenant
 *       -> verifikasi JWT + versi token -> kebijakan akses -> teruskan header konteks -> proxy.
 */
function buildGateway({ config, logger, resolveTenant, getKey, redis }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.locals.logger = logger;

  app.use(requestId());
  app.use(pinoHttp({ logger, genReqId: (req) => req.id, autoLogging: { ignore: (req) => req.url === '/health' } }));
  // Swagger UI hanya di development; dipasang sebelum helmet karena UI butuh skrip inline.
  if (!config.isProduction) mountDocs(app);

  app.use(helmet());
  app.use(cors({ origin: true, credentials: true }));
  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'gateway' }));

  const general = rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false, handler: (req, _res, next) => next(new AppError('RATE_LIMITED')) });
  const authLimiter = rateLimit({ windowMs: 10 * 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, handler: (req, _res, next) => next(new AppError('RATE_LIMITED')) });
  app.use(general);
  app.use(['/api/v1/auth/login', '/api/v1/auth/otp'], authLimiter);

  app.use(asyncHandler(async (req, _res, next) => {
    const route = matchGatewayRoute(req.path);
    if (!route) throw new AppError('ROUTE_NOT_FOUND', `Endpoint ${req.method} ${req.path} tidak ditemukan.`);
    req.route_ = route;

    req.tenant = route.access === 'platform' ? null : await resolveTenant(req);

    let auth = null;
    const header = req.get('Authorization') || '';
    if (header.startsWith('Bearer ') && route.access !== 'public') {
      auth = await verifyJwt(header.slice(7), { getKey, issuer: config.jwt.issuer, audience: config.jwt.audience });
      if (auth.typ !== TOKEN_TYPES.SERVICE && redis) {
        try {
          const latest = await redis.get(REDIS_KEYS.tokenVersion(auth.sub));
          if (latest && Number(latest) > Number(auth.tv || 0)) throw new AppError('TOKEN_REVOKED');
        } catch (err) {
          if (err instanceof AppError) throw err;
          logger.warn({ err: err.message }, 'redis tidak tersedia; cek pencabutan token dilewati');
        }
      }
    }

    const denied = authorizeRequest({ route, auth, tenant: req.tenant });
    if (denied) throw new AppError(denied.code, denied.message);

    // Header konteks: hapus nilai kiriman klien agar tidak bisa dipalsukan.
    delete req.headers['x-tenant-id'];
    delete req.headers['x-tenant-slug'];
    delete req.headers['x-user-id'];
    delete req.headers['x-roles'];
    req.headers['x-request-id'] = req.id;
    if (req.tenant) {
      req.headers['x-tenant-id'] = req.tenant.tenant_id;
      req.headers['x-tenant-slug'] = req.tenant.slug;
    }
    if (auth) {
      req.headers['x-user-id'] = auth.sub;
      req.headers['x-roles'] = (auth.roles || []).join(',');
    }
    next();
  }));

  app.use(createProxyMiddleware({
    changeOrigin: true,
    router: (req) => config.serviceUrls[req.route_.service],
    proxyTimeout: 10_000,
    timeout: 10_000,
    on: {
      error: (err, req, res) => {
        logger.error({ err: err.message, service: req.route_ && req.route_.service }, 'proxy gagal');
        if (!res.headersSent) {
          res.status(503).json({ error: { code: 'SERVICE_UNAVAILABLE', message: 'Layanan tujuan tidak tersedia.', request_id: req.id } });
        }
      },
    },
  }));

  app.use(notFound());
  app.use(errorHandler());
  return app;
}

module.exports = { buildGateway };
