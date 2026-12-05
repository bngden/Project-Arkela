'use strict';

/**
 * Klien Redis bersama (lazy). Dipakai gateway (rate limit, denylist token)
 * dan Identity (menaikkan token_version). Kunci yang sudah dipakai:
 *   tv:<user_id>      -> versi token terbaru pengguna (pencabutan seketika)
 *   tenant:<host>     -> cache resolusi tenant di gateway
 */
let client = null;

function getRedis(url) {
  if (!client) {
    const Redis = require('ioredis');
    client = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2, enableOfflineQueue: false });
  }
  return client;
}

const REDIS_KEYS = Object.freeze({
  tokenVersion: (userId) => `tv:${userId}`,
  tenantByHost: (host) => `tenant:${host}`,
});

module.exports = { getRedis, REDIS_KEYS };
