'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { SERVICES, GATEWAY, SERVICE_KEYS, getService, serviceUrlEnv } = require('@arkela/contracts');

let envLoaded = false;

/** Muat .env dari root repo (sekali saja). Variabel yang sudah ada di environment tidak ditimpa. */
function loadEnvFile() {
  if (envLoaded) return;
  envLoaded = true;
  const root = findRepoRoot();
  const file = path.join(root, '.env');
  if (fs.existsSync(file)) require('dotenv').config({ path: file, override: false });
}

function findRepoRoot(start = __dirname) {
  let dir = start;
  while (dir !== path.dirname(dir)) {
    const pkg = path.join(dir, 'package.json');
    if (fs.existsSync(pkg) && JSON.parse(fs.readFileSync(pkg, 'utf8')).workspaces) return dir;
    dir = path.dirname(dir);
  }
  return process.cwd();
}

function env(name, fallback) {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
}

/** URL setiap service, dibaca dari env <KEY>_SERVICE_URL atau default localhost:<port>. */
function serviceUrls() {
  const urls = {};
  for (const key of SERVICE_KEYS) urls[key] = env(serviceUrlEnv(key), `http://localhost:${SERVICES[key].port}`);
  return urls;
}

/**
 * Konfigurasi standar untuk service/gateway.
 * @param {string} key key service (lihat @arkela/contracts SERVICES) atau 'gateway'
 */
function loadConfig(key) {
  loadEnvFile();
  const isGateway = key === 'gateway';
  const svc = isGateway ? GATEWAY : getService(key);
  const upper = key.toUpperCase();
  const pgHost = env('POSTGRES_HOST', 'localhost');
  const pgPort = env('POSTGRES_PORT', '5432');
  const dbPassword = env(`${upper}_DB_PASSWORD`, `${key}_dev_password`);
  const urls = serviceUrls();

  return Object.freeze({
    key,
    name: svc.name,
    nodeEnv: env('NODE_ENV', 'development'),
    isProduction: env('NODE_ENV', 'development') === 'production',
    port: Number(env('PORT', svc.port)),
    logLevel: env('LOG_LEVEL', 'info'),
    databaseUrl: isGateway ? null : env('DATABASE_URL', `postgres://${svc.dbUser}:${dbPassword}@${pgHost}:${pgPort}/${svc.database}`),
    rabbitUrl: env('RABBITMQ_URL', 'amqp://arkela:arkela_dev@localhost:5672'),
    redisUrl: env('REDIS_URL', 'redis://localhost:6379'),
    jwt: {
      issuer: env('JWT_ISSUER', 'https://auth.arkela.id'),
      audience: env('JWT_AUDIENCE', 'arkela-api'),
      jwksUrl: env('JWKS_URL', `${urls.identity}/.well-known/jwks.json`),
    },
    serviceAuth: {
      clientId: key,
      clientSecret: env(`${upper}_CLIENT_SECRET`, `${key}_dev_secret`),
      tokenUrl: `${urls.identity}/internal/oauth/token`,
    },
    baseDomain: env('BASE_DOMAIN', 'arkela.local'),
    storage: {
      endpoint: env('S3_ENDPOINT', 'http://localhost:9000'),
      bucket: env('S3_BUCKET', 'arkela'),
      accessKey: env('S3_ACCESS_KEY', 'arkela'),
      secretKey: env('S3_SECRET_KEY', 'arkela_dev_secret'),
    },
    serviceUrls: urls,
  });
}

module.exports = { loadConfig, loadEnvFile, findRepoRoot, env, serviceUrls };
