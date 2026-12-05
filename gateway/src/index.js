'use strict';

const { loadConfig, createLogger, createJwksKeyProvider, createInternalClient, getRedis, env } = require('@arkela/common');
const { buildGateway } = require('./app');
const { createTenantResolver } = require('./tenantResolver');

function main() {
  const config = loadConfig('gateway');
  const logger = createLogger({ service: 'gateway', level: config.logLevel });
  const internal = createInternalClient({ config, logger });
  const redis = env('GATEWAY_USE_REDIS', 'true') === 'true' ? getRedis(config.redisUrl) : null;
  if (redis) redis.on('error', (err) => logger.warn({ err: err.message }, 'redis error'));

  const app = buildGateway({
    config,
    logger,
    redis,
    getKey: createJwksKeyProvider(config.jwt.jwksUrl),
    resolveTenant: createTenantResolver({ config, internal, logger }),
  });
  app.listen(config.port, () => logger.info({ port: config.port }, 'API Gateway berjalan'));
}

main();
