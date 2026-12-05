'use strict';

const express = require('express');
const pinoHttp = require('pino-http');
const { requestId } = require('./middleware/requestId');
const { notFound, errorHandler } = require('./middleware/errorHandler');

/**
 * Aplikasi Express standar untuk SEMUA service. Urutan middleware sudah ditetapkan;
 * service cukup memberikan router-nya.
 *
 * Endpoint bawaan: GET /health (liveness), GET /ready (DB + broker).
 * req.rawBody tersedia untuk verifikasi tanda tangan webhook.
 */
function createServiceApp({ config, logger, db = null, broker = null, router, extraLocals = {} }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.locals = Object.assign(app.locals, { config, logger, db, broker, ...extraLocals });

  app.use(requestId());
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      customProps: (req) => ({ request_id: req.id, tenant_id: req.tenantId || null, user_id: (req.auth && req.auth.userId) || null }),
      autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/ready' },
    }),
  );
  app.use(express.json({ limit: '1mb', verify: (req, _res, buf) => { req.rawBody = buf; } }));
  app.use(express.urlencoded({ extended: false }));

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: config.key }));
  app.get('/ready', async (_req, res) => {
    const checks = {};
    try {
      if (db) checks.database = (await db.ping()) ? 'ok' : 'fail';
    } catch {
      checks.database = 'fail';
    }
    if (broker) checks.broker = broker.isConnected() ? 'ok' : 'fail';
    const ok = Object.values(checks).every((v) => v === 'ok');
    res.status(ok ? 200 : 503).json({ status: ok ? 'ready' : 'not_ready', checks });
  });

  if (router) app.use(router);
  app.use(notFound());
  app.use(errorHandler());
  return app;
}

module.exports = { createServiceApp };
