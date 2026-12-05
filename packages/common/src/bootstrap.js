'use strict';

const path = require('node:path');
const { loadConfig } = require('./config');
const { createLogger } = require('./logger');
const { createDb } = require('./db');
const { runMigrations } = require('./db/migrate');
const { createBroker } = require('./events/broker');
const { startOutboxRelay } = require('./events/relay');
const { createInternalClient } = require('./clients/internal');
const { configureAuth } = require('./http/middleware/auth');
const { createServiceApp } = require('./http/createApp');
const { startJobs } = require('./jobs');
const { env } = require('./config');

async function connectWithRetry(fn, { logger, what, attempts = 15, delayMs = 2000 }) {
  for (let i = 1; ; i += 1) {
    try {
      return await fn();
    } catch (err) {
      if (i >= attempts) throw err;
      logger.warn({ attempt: i, err: err.message }, `${what} belum siap; mencoba lagi`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

/**
 * BOOTSTRAP STANDAR SERVICE. Isi src/index.js setiap service cukup:
 *
 *   bootstrapService({ key: 'scheduling', serviceDir: path.join(__dirname, '..'), buildRouter, handlers, jobs });
 *
 * Urutan: config -> logger -> auth -> DB (+migrasi) -> broker -> consumer -> outbox relay -> job -> HTTP.
 */
async function bootstrapService({ key, serviceDir, buildRouter, handlers = {}, jobs = [], getKey }) {
  const config = loadConfig(key);
  const logger = createLogger({ service: key, level: config.logLevel });
  configureAuth({ jwksUrl: config.jwt.jwksUrl, issuer: config.jwt.issuer, audience: config.jwt.audience, getKey });

  const db = createDb(config.databaseUrl, { logger });
  await connectWithRetry(() => db.ping(), { logger, what: 'database' });
  if (env('RUN_MIGRATIONS_ON_START', 'true') === 'true') {
    await runMigrations(db, path.join(serviceDir, 'migrations'), logger);
  }

  const broker = await connectWithRetry(() => createBroker({ url: config.rabbitUrl, serviceKey: key, logger }), { logger, what: 'rabbitmq' });
  const internal = createInternalClient({ config, logger });
  const deps = { config, logger, db, broker, internal };

  await broker.consume({ db, handlers: typeof handlers === 'function' ? handlers(deps) : handlers });
  const relay = startOutboxRelay({ db, broker, logger });
  const jobRunner = startJobs(typeof jobs === 'function' ? jobs(deps) : jobs, deps);

  const app = createServiceApp({ config, logger, db, broker, router: buildRouter(deps), extraLocals: { internal } });
  const server = app.listen(config.port, () => logger.info({ port: config.port }, `${config.name} berjalan`));

  const shutdown = async (signal) => {
    logger.info({ signal }, 'menghentikan service');
    relay.stop();
    jobRunner.stop();
    server.close();
    await broker.close();
    await db.close();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  return { app, server, deps };
}

module.exports = { bootstrapService, connectWithRetry };
